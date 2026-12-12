
package com.example.RideMate.service;

import com.example.RideMate.dto.RideRequestCreateRequest;
import com.example.RideMate.dto.RideRequestDTO;
import com.example.RideMate.dto.RideRequestDetailsDTO;
import com.example.RideMate.dto.RideRequestMatchDTO;
import com.example.RideMate.dto.RideRequestResponseDTO;
import com.example.RideMate.dto.RoutePointDTO;
import com.example.RideMate.entity.*;
import com.example.RideMate.repository.*;
import lombok.RequiredArgsConstructor;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.Point;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class RideRequestService {

    private final RideRequestRepository rideRequestRepository;
    private final UserRepository userRepository;
    private final TelegramBotService telegramBotService;
    private final VehicleService vehicleService;
    private final MatchRepository matchRepository;
    private final GeometryFactory geometryFactory;
    private final RouteService routeService;
    private final RouteSubscriptionRepository routeSubscriptionRepository;
    private final ReviewRepository reviewRepository;
    private final NominatimGeocodingService geocoding;

    private final java.util.concurrent.ExecutorService notifyExecutor =
            java.util.concurrent.Executors.newSingleThreadExecutor();

    public RouteService getRouteService() {
        return routeService;
    }

    @Transactional
    public RideRequestResponseDTO createRequest(RideRequestCreateRequest request, Long telegramId) {
        User user = userRepository.findByTelegramId(telegramId)
                .orElseThrow(() -> new RuntimeException("Пользователь не найден"));

        if (user.getStatus() == UserStatus.BANNED) {
            throw new RuntimeException("Аккаунт заблокирован");
        }
        if (user.getStatus() == UserStatus.RESTRICTED) {
            throw new RuntimeException("Аккаунт ограничен: дождитесь проверки модератором");
        }

        if (Math.abs(request.fromLat() - request.toLat()) < 0.0001 && Math.abs(request.fromLon() - request.toLon()) < 0.0001) {
            throw new RuntimeException("Точки отправления и назначения не могут совпадать");
        }

        Optional<RideRequest> activeRequest = rideRequestRepository
                .findFirstByUserIdAndStatus(user.getId(), RideStatus.ACTIVE);
        if (activeRequest.isPresent()) {
            throw new RuntimeException("У вас уже есть активная заявка. Отмените её или отредактируйте.");
        }

        RideRequest rideRequest = buildFromRequest(new RideRequest(), request, user);
        RideRequest saved = rideRequestRepository.save(rideRequest);

        final List<Long> subscriberChatIds = routeSubscriptionRepository.findMatchingSubscriptions(
                        saved.getFromLocation().getY(), saved.getFromLocation().getX(),
                        saved.getToLocation().getY(), saved.getToLocation().getX()).stream()
                .map(s -> s.getUser())
                .filter(u -> u != null && u.getChatId() != null && !u.getTelegramId().equals(telegramId))
                .map(User::getChatId)
                .toList();

        Role oppositeRole = (request.role() == Role.PASSENGER) ? Role.DRIVER : Role.PASSENGER;
        final List<Long> compatibleChatIds = rideRequestRepository.findCompatibleRequests(
                        oppositeRole.name(),
                        request.fromLat(), request.fromLon(),
                        request.toLat(), request.toLon(),
                        5000, 5000, 10).stream()
                .map(RideRequest::getUser)
                .filter(u -> u != null && u.getChatId() != null && !u.getTelegramId().equals(telegramId))
                .map(User::getChatId)
                .toList();

        final String who = saved.getRole() == Role.DRIVER ? "водитель" : "пассажир";
        final String creatorName = (user.getFirstName() != null ? user.getFirstName() : "Пользователь")
                + (user.getLastName() != null ? " " + user.getLastName() : "");
        final double fLat = request.fromLat(), fLon = request.fromLon();
        final double tLat = request.toLat(), tLon = request.toLon();
        final String depStr = request.departureTime() != null ? request.departureTime().toString() : "не указано";

        notifyExecutor.submit(() -> {
            try {
                String fromAddr = geocoding.addressOf(fLat, fLon);
                String toAddr   = geocoding.addressOf(tLat, tLon);
                for (Long chatId : subscriberChatIds) {
                    telegramBotService.sendMessage(chatId, String.format(
                            "🔔 По вашему маршруту едет %s: %s\n%s → %s\nОткройте RideMate, чтобы откликнуться.",
                            who, creatorName, fromAddr, toAddr));
                    try { Thread.sleep(1100); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); return; }
                }
                for (Long chatId : compatibleChatIds) {
                    telegramBotService.sendMessage(chatId, String.format(
                            "🔔 Новая заявка от %s\nОткуда: %s\nКуда: %s\nВремя: %s",
                            creatorName, fromAddr, toAddr, depStr));
                    try { Thread.sleep(1100); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); return; }
                }
            } catch (Exception e) {
                System.err.println("async notify failed: " + e.getMessage());
            }
        });
        return toDTO(saved, user);
    }

    @Transactional
    public RideRequestResponseDTO editRequest(Long telegramId, Long requestId, RideRequestCreateRequest request) {
        User user = userRepository.findByTelegramId(telegramId)
                .orElseThrow(() -> new RuntimeException("Пользователь не найден"));
        RideRequest ride = rideRequestRepository.findById(requestId)
                .orElseThrow(() -> new RuntimeException("Заявка не найдена"));

        if (!ride.getUser().getId().equals(user.getId())) {
            throw new RuntimeException("Можно редактировать только свою заявку");
        }
        if (ride.getStatus() != RideStatus.ACTIVE) {
            throw new RuntimeException("Редактировать можно только активную заявку");
        }

        buildFromRequest(ride, request, user);
        RideRequest saved = rideRequestRepository.save(ride);

        // Подписчики — асинхронно
        if (request.role() == Role.DRIVER) {
            notifySubscribersAsync(saved, user);
        }

        // Уведомляем тех, кто уже откликнулся — тоже асинхронно
        List<Match> pendingMatches = matchRepository.findByRideRequestIdAndStatus(saved.getId(), MatchStatus.PENDING);
        final List<Long> responderChatIds = pendingMatches.stream()
                .map(Match::getResponder)
                .filter(r -> r != null && r.getChatId() != null)
                .map(User::getChatId)
                .toList();

        notifyExecutor.submit(() -> {
            for (Long chatId : responderChatIds) {
                try {
                    telegramBotService.sendMessage(chatId,
                            "⚠️ Владелец заявки изменил детали маршрута или время. Пожалуйста, проверьте заявку перед подтверждением.");
                } catch (Exception e) {
                    System.err.println("notify responder failed: " + e.getMessage());
                }
            }
        });

        return toDTO(saved, user);
    }

    /** Асинхронная версия notifySubscribers */
    private void notifySubscribersAsync(RideRequest ride, User creator) {
        final double fLat = ride.getFromLocation().getY();
        final double fLon = ride.getFromLocation().getX();
        final double tLat = ride.getToLocation().getY();
        final double tLon = ride.getToLocation().getX();
        final String role = ride.getRole().name();
        final String creatorFirstName = creator.getFirstName() != null ? creator.getFirstName() : "Пользователь";
        final String creatorLastName = creator.getLastName() != null ? creator.getLastName() : "";
        final Long creatorTelegramId = creator.getTelegramId();

        List<RouteSubscription> subs = routeSubscriptionRepository.findMatchingSubscriptions(fLat, fLon, tLat, tLon);
        final List<Long> subscriberChatIds = subs.stream()
                .map(RouteSubscription::getUser)
                .filter(u -> u != null && !u.getTelegramId().equals(creatorTelegramId) && u.getChatId() != null)
                .map(User::getChatId)
                .toList();

        notifyExecutor.submit(() -> {
            try {
                String fromAddr = geocoding.addressOf(fLat, fLon);
                String toAddr = geocoding.addressOf(tLat, tLon);
                String who = "DRIVER".equals(role) ? "водитель" : "пассажир";

                for (Long chatId : subscriberChatIds) {
                    String text = String.format(
                            "🔔 По вашему маршруту едет %s: %s %s\n%s → %s\nОткройте RideMate, чтобы откликнуться.",
                            who, creatorFirstName, creatorLastName, fromAddr, toAddr);
                    telegramBotService.sendMessage(chatId, text);
                    try { Thread.sleep(1100); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); return; }
                }
            } catch (Exception e) {
                System.err.println("async notifySubscribers failed: " + e.getMessage());
            }
        });
    }

    private RideRequest buildFromRequest(RideRequest rideRequest, RideRequestCreateRequest request, User user) {
        rideRequest.setUser(user);
        rideRequest.setRole(request.role());

        Point from = geometryFactory.createPoint(new Coordinate(request.fromLon(), request.fromLat()));
        Point to = geometryFactory.createPoint(new Coordinate(request.toLon(), request.toLat()));
        rideRequest.setFromLocation(from);
        rideRequest.setToLocation(to);
        rideRequest.setDepartureTime(request.departureTime());
        rideRequest.setPassengerCount(request.passengerCount());
        rideRequest.setAvailableSeats(request.availableSeats());
        rideRequest.setNote(request.note());
        rideRequest.setReminderSent(false);
        rideRequest.setTimeFlexibilityMinutes(
                request.timeFlexibilityMinutes() != null ? request.timeFlexibilityMinutes() : 30
        );

        List<double[]> wp = new ArrayList<>();
        if (request.waypoints() != null) {
            for (RoutePointDTO w : request.waypoints()) {
                wp.add(new double[]{w.lat(), w.lon()});
            }
        }
        List<LineString> alternatives = routeService.buildRouteAlternatives(from, wp, to);
        LineString chosen = alternatives.get(0);
        if (request.routeIndex() != null
                && request.routeIndex() >= 0
                && request.routeIndex() < alternatives.size()) {
            chosen = alternatives.get(request.routeIndex());
        }
        rideRequest.setRoute(chosen);

        if (request.waypoints() != null && !request.waypoints().isEmpty()) {
            try {
                com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();
                rideRequest.setWaypointsJson(mapper.writeValueAsString(request.waypoints()));
            } catch (Exception e) {
                rideRequest.setWaypointsJson(null);
            }
        } else {
            rideRequest.setWaypointsJson(null);
        }

        if (request.role() == Role.DRIVER && request.pricePerSeat() != null) {
            if (request.pricePerSeat().compareTo(BigDecimal.ZERO) < 0) {
                throw new RuntimeException("Цена не может быть отрицательной");
            }
            String userCurrency = user.getCurrency() != null ? user.getCurrency() : "BYN";
            BigDecimal limit = MAX_PRICE_LIMITS.getOrDefault(userCurrency, new BigDecimal("500"));
            if (request.pricePerSeat().compareTo(limit) > 0) {
                throw new RuntimeException("Цена выглядит некорректной (максимум " + limit + " " + userCurrency + ")");
            }
            rideRequest.setPricePerSeat(request.pricePerSeat());
        } else if (request.role() == Role.PASSENGER) {
            rideRequest.setPricePerSeat(null);
        }

        if (request.role() == Role.DRIVER && request.availableSeats() != null) {
            Vehicle vehicle = vehicleService.getVehicleForUser(user.getTelegramId());
            if (vehicle != null && request.availableSeats() > vehicle.getSeats()) {
                throw new RuntimeException("В вашей машине только " + vehicle.getSeats() + " мест");
            }
        }

        return rideRequest;
    }

    private static final Map<String, BigDecimal> MAX_PRICE_LIMITS = Map.of(
            "BYN", new BigDecimal("500"),
            "RUB", new BigDecimal("15000"),
            "KZT", new BigDecimal("50000"),
            "UZS", new BigDecimal("1000000"),
            "USD", new BigDecimal("200")
    );

    private void notifySubscribers(RideRequest ride, User creator) {
        List<RouteSubscription> subs = routeSubscriptionRepository.findMatchingSubscriptions(
                ride.getFromLocation().getY(), ride.getFromLocation().getX(),
                ride.getToLocation().getY(), ride.getToLocation().getX());

        final List<Long> subChatIds = subs.stream()
                .map(RouteSubscription::getUser)
                .filter(u -> u != null && !u.getTelegramId().equals(creator.getTelegramId()) && u.getChatId() != null)
                .map(User::getChatId)
                .toList();

        final String who = ride.getRole() == Role.DRIVER ? "водитель" : "пассажир";
        final String creatorName = (creator.getFirstName() != null ? creator.getFirstName() : "Пользователь")
                + (creator.getLastName() != null ? " " + creator.getLastName() : "");
        final double fLat = ride.getFromLocation().getY(), fLon = ride.getFromLocation().getX();
        final double tLat = ride.getToLocation().getY(), tLon = ride.getToLocation().getX();

        notifyExecutor.submit(() -> {
            try {
                String fromAddr = geocoding.addressOf(fLat, fLon);
                String toAddr   = geocoding.addressOf(tLat, tLon);
                for (Long chatId : subChatIds) {
                    telegramBotService.sendMessage(chatId, String.format(
                            "🔔 По вашему маршруту едет %s: %s\n%s → %s\nОткройте RideMate, чтобы откликнуться.",
                            who, creatorName, fromAddr, toAddr));
                    try { Thread.sleep(1100); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); return; }
                }
            } catch (Exception e) {
                System.err.println("async notifySubscribers failed: " + e.getMessage());
            }
        });
    }

    public List<RideRequestDTO> getUserRequests(Long telegramId, RideStatus status) {
        User user = userRepository.findByTelegramId(telegramId)
                .orElseThrow(() -> new RuntimeException("Пользователь не найден"));

        List<RideRequest> requests;
        if (status != null) {
            if (status == RideStatus.ACTIVE) {
                requests = rideRequestRepository.findByUserIdAndStatusIn(
                        user.getId(),
                        List.of(RideStatus.ACTIVE, RideStatus.MATCHED)
                );
            } else {
                requests = rideRequestRepository.findByUserIdAndStatus(user.getId(), status);
            }
        } else {
            requests = rideRequestRepository.findByUserId(user.getId());
        }

        return requests.stream()
                .map(r -> toRideRequestDTO(r, user))
                .toList();
    }

    @Transactional(readOnly = true)
    public RideRequestDetailsDTO getDetails(Long requestId, Long viewerTelegramId) {
        RideRequest r = rideRequestRepository.findById(requestId)
                .orElseThrow(() -> new RuntimeException("Заявка не найдена"));
        User owner = r.getUser();
        Vehicle vehicle = null;
        if (r.getRole() == Role.DRIVER) {
            vehicle = vehicleService.getVehicleForUser(owner.getTelegramId());
        }
        String ownerName = owner.getFirstName() != null && !owner.getFirstName().isBlank()
                ? owner.getFirstName() : "Пользователь";
        if (owner.getLastName() != null && !owner.getLastName().isBlank()) {
            ownerName += " " + owner.getLastName();
        }
        boolean isMine = viewerTelegramId != null && owner.getTelegramId().equals(viewerTelegramId);
        return new RideRequestDetailsDTO(
                r.getId(),
                r.getRole().name(),
                r.getFromLocation().getY(),
                r.getFromLocation().getX(),
                r.getToLocation().getY(),
                r.getToLocation().getX(),
                r.getDepartureTime(),
                r.getPassengerCount(),
                r.getAvailableSeats(),
                r.getNote(),
                r.getTimeFlexibilityMinutes(),
                r.getStatus().name(),
                r.getCreatedAt(),
                r.getPricePerSeat(),
                ownerName,
                owner.getUsername(),
                owner.getTelegramId(),
                owner.getRating(),
                owner.getTripCount(),
                owner.getPhotoUrl(),      // ← новое
                owner.getAboutMe(),       // ← новое
                vehicle != null ? vehicle.getBrand() : null,
                vehicle != null ? vehicle.getModel() : null,
                vehicle != null ? vehicle.getColor() : null,
                vehicle != null ? vehicle.getSeats() : null,
                isMine,
                parseWaypoints(r.getWaypointsJson())
        );
    }

    public List<RideRequestMatchDTO> findCompatibleAsDTO(
            Role role,
            double fromLat, double fromLon,
            double toLat, double toLon,
            double fromRadiusMeters, double toRadiusMeters,
            LocalDateTime departureTime,
            int limit,
            int flexibilityMinutes,
            Long myRideRequestId,
            Long viewerTelegramId
    ) {
        List<RideRequest> requests;

        if (role == Role.DRIVER) {
            requests = rideRequestRepository.findRequestsAlongRoute(
                    fromLat, fromLon, toLat, toLon, fromRadiusMeters, toRadiusMeters, limit);
            if (requests.size() < 3) {
                List<RideRequest> fallback = rideRequestRepository.findCompatibleRequests(
                        role.name(), fromLat, fromLon, toLat, toLon,
                        fromRadiusMeters, toRadiusMeters, limit);
                var seen = new java.util.HashSet<Long>();
                var merged = new java.util.ArrayList<RideRequest>();
                for (RideRequest r : requests) {
                    if (seen.add(r.getId())) merged.add(r);
                }
                for (RideRequest r : fallback) {
                    if (seen.add(r.getId())) merged.add(r);
                }
                requests = merged.stream().limit(limit).toList();
            }
        } else {
            RideRequest myRide = null;
            if (myRideRequestId != null) {
                myRide = rideRequestRepository.findById(myRideRequestId).orElse(null);
            }
            if (myRide != null && myRide.getRoute() != null) {
                requests = rideRequestRepository.findPassengersAlongRoute(
                        myRide.getRoute(), fromRadiusMeters, toRadiusMeters, limit);
            } else {
                requests = rideRequestRepository.findCompatibleRequests(
                        role.name(), fromLat, fromLon, toLat, toLon,
                        fromRadiusMeters, toRadiusMeters, limit);
            }
        }

        requests = requests.stream()
                .filter(r -> !r.getUser().getTelegramId().equals(viewerTelegramId))
                .filter(r -> r.getUser().getStatus() == null
                        || r.getUser().getStatus() == UserStatus.ACTIVE)
                .toList();

        Set<Long> myRespondedIds = matchRepository.findByResponderTelegramId(viewerTelegramId).stream()
                .filter(m -> m.getStatus() != MatchStatus.REJECTED)
                .map(m -> m.getRideRequest().getId())
                .collect(Collectors.toSet());

        List<RideRequest> filtered = requests.stream()
                .filter(r -> !r.getUser().getTelegramId().equals(viewerTelegramId))
                .filter(r -> r.getUser().getStatus() == null
                        || r.getUser().getStatus() == UserStatus.ACTIVE)
                .filter(r -> !myRespondedIds.contains(r.getId()))
                .filter(r -> !isFullyBooked(r))
                .toList();

        return filtered.stream()
                .map(r -> toMatchDTO(r, fromLat, fromLon, toLat, toLon, departureTime))
                .filter(dto -> dto.score() >= 40)
                .sorted(Comparator.comparingDouble(RideRequestMatchDTO::score).reversed())
                .toList();
    }

    @Transactional
    public void cancelRequest(Long telegramId, Long requestId) {
        RideRequest ride = rideRequestRepository.findById(requestId)
                .orElseThrow(() -> new RuntimeException("Заявка не найдена"));

        if (!ride.getUser().getTelegramId().equals(telegramId)) {
            throw new RuntimeException("Можно отменить только свою заявку");
        }

        if (ride.getAcceptedMatchId() != null) {
            Match acc = matchRepository.findById(ride.getAcceptedMatchId()).orElse(null);
            if (acc != null && (acc.getDriverOutcome() != null || acc.getPassengerOutcome() != null)) {
                throw new RuntimeException("По брони уже зафиксирован исход — отмена заявки невозможна.");
            }
        }

        List<Match> pendingMatches = matchRepository.findByRideRequestIdAndStatus(ride.getId(), MatchStatus.PENDING);
        for (Match m : pendingMatches) {
            User responder = m.getResponder();
            if (responder != null && responder.getChatId() != null) {
                telegramBotService.sendMessage(responder.getChatId(),
                        "⚠️ Заявка, на которую вы откликнулись, была отменена её владельцем.");
            }
        }

        if (ride.getAcceptedMatchId() != null) {
            Match accepted = matchRepository.findById(ride.getAcceptedMatchId()).orElse(null);
            if (accepted != null && accepted.getStatus() != MatchStatus.REJECTED) {
                User other = accepted.getResponder();
                if (other != null && other.getChatId() != null) {
                    telegramBotService.sendMessage(other.getChatId(),
                            "❌ Владелец отменил поездку, которую вы подтвердили. Приносим извинения.");
                }
            }
        }

        int updated = rideRequestRepository.cancelRequest(requestId, telegramId);
        if (updated == 0) {
            throw new RuntimeException("Заявка не найдена или вы не можете её отменить");
        }
    }

    private RideRequestResponseDTO toDTO(RideRequest rideRequest, User user) {
        return new RideRequestResponseDTO(
                rideRequest.getId(),
                rideRequest.getRole().name(),
                rideRequest.getFromLocation().getY(),
                rideRequest.getFromLocation().getX(),
                rideRequest.getToLocation().getY(),
                rideRequest.getToLocation().getX(),
                rideRequest.getDepartureTime(),
                rideRequest.getPassengerCount(),
                rideRequest.getAvailableSeats(),
                rideRequest.getNote(),
                rideRequest.getTimeFlexibilityMinutes(),
                rideRequest.getStatus().name(),
                parseWaypoints(rideRequest.getWaypointsJson())
        );
    }

    private RideRequestMatchDTO toMatchDTO(RideRequest r, double requestFromLat, double requestFromLon,
                                           double requestToLat, double requestToLon, LocalDateTime requestTime) {
        String vehicleBrand = null;
        String vehicleModel = null;
        String vehicleColor = null;
        Integer vehicleSeats = null;
        if (r.getRole() == Role.DRIVER) {
            Vehicle vehicle = vehicleService.getVehicleForUser(r.getUser().getTelegramId());
            if (vehicle != null) {
                vehicleBrand = vehicle.getBrand();
                vehicleModel = vehicle.getModel();
                vehicleColor = vehicle.getColor();
                vehicleSeats = vehicle.getSeats();
            }
        }

        double score = 100.0;

        double dist = calculateDistance(requestFromLat, requestFromLon,
                r.getFromLocation().getY(), r.getFromLocation().getX());
        score -= Math.min(dist / 1000.0 * 0.4, 20);

        double toDist = calculateDistance(requestToLat, requestToLon,
                r.getToLocation().getY(), r.getToLocation().getX());
        score -= Math.min(toDist / 1000.0 * 0.5, 45);

        if (r.getRoute() != null) {
            Point myFrom = geometryFactory.createPoint(new Coordinate(requestFromLon, requestFromLat));
            Point myTo = geometryFactory.createPoint(new Coordinate(requestToLon, requestToLat));
            double dev = Math.min(
                    deviationMeters(myFrom, r.getRoute()),
                    deviationMeters(myTo, r.getRoute()));
            score -= Math.min(dev / 1000.0 * 0.5, 25);
        }

        if (r.getDepartureTime() != null && requestTime != null) {
            long diffMin = Math.abs(Duration.between(r.getDepartureTime(), requestTime).toMinutes());
            score -= Math.min(diffMin * 0.2, 20);
        }

        User u = r.getUser();
        if (u.getRating() != null && u.getRating() > 4.0) {
            score += Math.min((u.getRating() - 4.0) * 10, 10);
        }

        score = Math.max(0, Math.min(100, score));

        return new RideRequestMatchDTO(
                r.getId(),
                r.getUser().getFirstName() != null && !r.getUser().getFirstName().isBlank()
                        ? r.getUser().getFirstName() : "Пользователь",
                r.getRole().name(),
                r.getFromLocation().getY(),
                r.getFromLocation().getX(),
                r.getToLocation().getY(),
                r.getToLocation().getX(),
                r.getDepartureTime(),
                r.getPassengerCount(),
                r.getAvailableSeats(),
                r.getNote(),
                r.getCreatedAt(),
                r.getUser().getTelegramId(),
                vehicleBrand,
                vehicleModel,
                vehicleColor,
                vehicleSeats,
                r.getTimeFlexibilityMinutes(),
                score,
                r.getPricePerSeat()
        );
    }

    private double deviationMeters(Point p, LineString route) {
        if (p == null || route == null) return 0;
        double metersPerDegLat = 111_320.0;
        double metersPerDegLon = 111_320.0 * Math.cos(Math.toRadians(p.getY()));
        double best = Double.MAX_VALUE;
        for (Coordinate c : route.getCoordinates()) {
            double dx = (p.getX() - c.x) * metersPerDegLon;
            double dy = (p.getY() - c.y) * metersPerDegLat;
            double d = Math.sqrt(dx * dx + dy * dy);
            if (d < best) best = d;
        }
        return best;
    }

    private double calculateDistance(double lat1, double lon1, double lat2, double lon2) {
        double earthRadius = 6371000;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) *
                        Math.sin(dLon / 2) * Math.sin(dLon / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return earthRadius * c;
    }

    private RideRequestDTO toRideRequestDTO(RideRequest r, User user) {
        boolean hasReviewed = reviewRepository.existsByRideRequestIdAndReviewerId(r.getId(), user.getId());
        return new RideRequestDTO(
                r.getId(),
                r.getRole().name(),
                r.getFromLocation().getY(),
                r.getFromLocation().getX(),
                r.getToLocation().getY(),
                r.getToLocation().getX(),
                r.getDepartureTime(),
                r.getPassengerCount(),
                r.getAvailableSeats(),
                r.getNote(),
                r.getTimeFlexibilityMinutes(),
                r.getStatus().name(),
                r.getCreatedAt(),
                r.getAcceptedMatchId(),
                r.getPricePerSeat(),
                hasReviewed,
                parseWaypoints(r.getWaypointsJson())
        );
    }

    @Transactional
    public void completeRide(Long rideRequestId, Long telegramId) {
        throw new UnsupportedOperationException("Завершение поездки осуществляется через отчет о поездке в деталях заявки.");
    }

    @Scheduled(fixedRate = 60000)
    @Transactional
    public void expireOldRequests() {
        LocalDateTime now = LocalDateTime.now();
        List<RideRequest> pastRequests = rideRequestRepository.findByStatusAndDepartureTimeBefore(RideStatus.ACTIVE, now);

        for (RideRequest r : pastRequests) {
            int flex = r.getTimeFlexibilityMinutes() != null ? r.getTimeFlexibilityMinutes() : 30;
            LocalDateTime expireTime = r.getDepartureTime().plusMinutes(flex);

            if (expireTime.isBefore(now)) {
                User owner = r.getUser();
                if (owner != null && owner.getChatId() != null) {
                    String fromAddr = geocoding.addressOf(r.getFromLocation().getY(), r.getFromLocation().getX());
                    String toAddr   = geocoding.addressOf(r.getToLocation().getY(),   r.getToLocation().getX());
                    telegramBotService.sendMessage(owner.getChatId(),
                            "⏰ Ваша заявка истекла — время выезда прошло.\n" + fromAddr + " → " + toAddr +
                                    "\nСоздайте новую, если поездка ещё актуальна.");
                }

                List<Match> pendingMatches = matchRepository.findByRideRequestIdAndStatus(r.getId(), MatchStatus.PENDING);
                for (Match m : pendingMatches) {
                    User responder = m.getResponder();
                    if (responder != null && responder.getChatId() != null) {
                        telegramBotService.sendMessage(responder.getChatId(),
                                "⏰ Заявка, на которую вы откликнулись, истекла. Время выезда прошло.");
                    }
                    m.setStatus(MatchStatus.REJECTED);
                    matchRepository.save(m);
                }

                r.setStatus(RideStatus.EXPIRED);
                rideRequestRepository.save(r);
            }
        }

        // 🔥 Долговисящие MATCHED без подтверждённой брони — тоже протухают
        List<RideRequest> staleMatched = rideRequestRepository
                .findByStatusAndDepartureTimeBefore(RideStatus.MATCHED, now.minusHours(24));
        for (RideRequest r : staleMatched) {
            Match m = r.getAcceptedMatchId() != null
                    ? matchRepository.findById(r.getAcceptedMatchId()).orElse(null)
                    : null;
            boolean confirmed = m != null &&
                    (m.getStatus() == MatchStatus.CONFIRMED || m.getStatus() == MatchStatus.COMPLETED);
            if (confirmed) continue; // подтверждённые брони закрываются отчётом о поездке

            User owner = r.getUser();
            if (owner != null && owner.getChatId() != null) {
                telegramBotService.sendMessage(owner.getChatId(),
                        "⏰ Бронь по вашей заявке так и не была подтверждена — заявка закрыта.");
            }
            List<Match> pendingMatches = matchRepository.findByRideRequestIdAndStatus(r.getId(), MatchStatus.PENDING);
            for (Match m2 : pendingMatches) {
                m2.setStatus(MatchStatus.REJECTED);
                matchRepository.save(m2);
                User responder = m2.getResponder();
                if (responder != null && responder.getChatId() != null) {
                    telegramBotService.sendMessage(responder.getChatId(),
                            "⏰ Заявка, на которую вы откликнулись, закрыта по истечении времени.");
                }
            }
            r.setStatus(RideStatus.EXPIRED);
            rideRequestRepository.save(r);
        }
    }

    @Transactional(readOnly = true)
    public List<double[]> getRouteCoords(Long requestId) {
        RideRequest r = rideRequestRepository.findById(requestId)
                .orElseThrow(() -> new RuntimeException("Заявка не найдена"));
        if (r.getRoute() == null) return List.of();
        List<double[]> result = new ArrayList<>();
        for (Coordinate c : r.getRoute().getCoordinates()) {
            result.add(new double[]{c.y, c.x});
        }
        return result;
    }

    public List<List<double[]>> getRouteAlternativesCoords(Point from, List<double[]> waypoints, Point to) {
        List<LineString> alternatives = routeService.buildRouteAlternatives(from, waypoints, to);
        List<List<double[]>> result = new ArrayList<>();
        for (LineString line : alternatives) {
            List<double[]> coords = new ArrayList<>();
            for (Coordinate c : line.getCoordinates()) {
                coords.add(new double[]{c.y, c.x});
            }
            result.add(coords);
        }
        return result;
    }

    private List<RoutePointDTO> parseWaypoints(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();
            return mapper.readValue(json, new com.fasterxml.jackson.core.type.TypeReference<List<RoutePointDTO>>() {});
        } catch (Exception e) {
            return List.of();
        }
    }

    @Transactional(readOnly = true)
    public List<RideRequestResponseDTO> findNearbyRides(double lat, double lon, int radiusMeters, Long telegramId) {
        User user = userRepository.findByTelegramId(telegramId)
                .orElseThrow(() -> new RuntimeException("Пользователь не найден"));
        Point userPoint = geometryFactory.createPoint(new Coordinate(lon, lat));
        userPoint.setSRID(4326);
        List<RideRequest> nearby = rideRequestRepository.findActiveRidesNearLocation(userPoint, radiusMeters, user.getId());
        Role oppositeRole = (user.getRole() == Role.DRIVER) ? Role.PASSENGER : Role.DRIVER;
        Set<Long> myRespondedIds = matchRepository.findByResponderTelegramId(telegramId).stream()
                .filter(m -> m.getStatus() != MatchStatus.REJECTED)
                .map(m -> m.getRideRequest().getId())
                .collect(Collectors.toSet());
        List<RideRequest> filtered = nearby.stream()
                .filter(r -> r.getRole() == oppositeRole)
                .filter(r -> !myRespondedIds.contains(r.getId()))
                .filter(r -> !isFullyBooked(r))
                .collect(Collectors.toList());
        return filtered.stream().map(r -> toDTO(r, user)).collect(Collectors.toList());
    }



    /** Заявка полностью закрыта подтверждёнными бронями — не показывать в поиске. */
    private boolean isFullyBooked(RideRequest r) {
        List<Match> confirmed = matchRepository.findByRideRequestIdAndStatus(r.getId(), MatchStatus.CONFIRMED);
        if (confirmed.isEmpty()) return false;
        if (r.getRole() == Role.PASSENGER) {
            int booked = confirmed.stream().mapToInt(Match::getSeats).sum();
            int need = r.getPassengerCount() != null ? r.getPassengerCount() : 1;
            return booked >= need;
        } else {
            // У водителя смотрим оставшиеся места: если 0 — заявка закрыта
            return r.getAvailableSeats() == null || r.getAvailableSeats() <= 0;
        }
    }
}