package com.example.RideMate.controller;

import com.example.RideMate.entity.*;
import com.example.RideMate.repository.*;
import com.example.RideMate.service.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    @Value("${app.admin.token}")
    private String adminToken;

    private final UserRepository userRepository;
    private final ReportRepository reportRepository;
    private final MatchRepository matchRepository;
    private final RideRequestRepository rideRequestRepository;
    private final MessageRepository messageRepository;
    private final ReviewRepository reviewRepository;
    private final VehicleRepository vehicleRepository;
    private final SupportMessageRepository supportMessageRepository;
    private final AdminActionRepository adminActionRepository;
    private final MatchService matchService;
    private final SafetyService safetyService;
    private final TelegramBotService telegramBotService;
    private final NominatimGeocodingService geocoding;

    private final ExecutorService broadcastExecutor = Executors.newSingleThreadExecutor();

    public AdminController(UserRepository userRepository,
                           ReportRepository reportRepository,
                           MatchRepository matchRepository,
                           RideRequestRepository rideRequestRepository,
                           MessageRepository messageRepository,
                           ReviewRepository reviewRepository,
                           VehicleRepository vehicleRepository,
                           SupportMessageRepository supportMessageRepository,
                           AdminActionRepository adminActionRepository,
                           MatchService matchService,
                           SafetyService safetyService,
                           TelegramBotService telegramBotService,
                           NominatimGeocodingService geocoding) {
        this.userRepository = userRepository;
        this.reportRepository = reportRepository;
        this.matchRepository = matchRepository;
        this.rideRequestRepository = rideRequestRepository;
        this.messageRepository = messageRepository;
        this.reviewRepository = reviewRepository;
        this.vehicleRepository = vehicleRepository;
        this.supportMessageRepository = supportMessageRepository;
        this.adminActionRepository = adminActionRepository;
        this.matchService = matchService;
        this.safetyService = safetyService;
        this.telegramBotService = telegramBotService;
        this.geocoding = geocoding;
    }

    // ==================== ИНФРАСТРУКТУРА ====================

    private void check(String token) {
        if (!adminToken.equals(token)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Неверный админ-токен");
        }
    }

    private String tokenRef(String token) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 4; i++) sb.append(String.format("%02x", h[i]));
            return sb.toString();
        } catch (Exception e) {
            return "unknown";
        }
    }

    private void log(String token, String operator, String action, String targetType, Long targetId, String details) {
        try {
            AdminAction a = new AdminAction();
            a.setAdminRef(tokenRef(token));
            a.setOperator(operator);
            a.setAction(action);
            a.setTargetType(targetType);
            a.setTargetId(targetId);
            a.setDetails(details);
            adminActionRepository.save(a);
        } catch (Exception e) {
            System.err.println("admin log failed: " + e.getMessage());
        }
    }

    private String name(User u) {
        if (u == null) return "—";
        String n = (u.getFirstName() == null ? "" : u.getFirstName())
                + (u.getLastName() == null ? "" : " " + u.getLastName());
        return n.isBlank() ? (u.getUsername() != null ? "@" + u.getUsername() : "Пользователь") : n.trim();
    }

    private String esc(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    // ==================== DTO ====================

    public record AdminUserDTO(
            Long id, Long telegramId, String name, String username, String status,
            Double rating, Integer tripCount, Integer noShowCount,
            String phone, Boolean phoneVerified, String role,
            String vehicleBrand, String vehicleModel, String vehicleColor, Integer vehicleSeats,
            String aboutMe, String banReason, LocalDateTime bannedAt, LocalDateTime createdAt
    ) {}

    public record PageDTO<T>(List<T> items, int page, int size, long total, int totalPages) {}

    public record AdminReportDTO(
            Long id, String reporter, Long reporterTg, String reported, Long reportedTg,
            String reason, String details, String status, String reportedStatus,
            LocalDateTime createdAt, LocalDateTime resolvedAt, String resolutionNote
    ) {}

    public record AdminDisputeDTO(
            Long matchId, Long rideRequestId,
            String owner, Long ownerTg, String responder, Long responderTg,
            boolean ownerIsDriver,
            String driverOutcome, String passengerOutcome,
            String fromAddr, String toAddr, LocalDateTime departureTime,
            String rideStatus
    ) {}

    public record AdminRideDTO(
            Long id, String role, String ownerName, Long ownerTg,
            String fromAddr, String toAddr,
            double fromLat, double fromLon, double toLat, double toLon,
            LocalDateTime departureTime, String status,
            Integer passengerCount, Integer availableSeats, BigDecimal pricePerSeat,
            String note, LocalDateTime createdAt
    ) {}

    public record AdminSupportDTO(
            Long id, Long userTg, String userName, String topic, String message,
            String status, LocalDateTime createdAt, String adminReply, LocalDateTime repliedAt
    ) {}

    public record AdminReviewDTO(
            Long id, String author, Long authorTg, String reviewed, Long reviewedTg,
            Integer rating, String comment, Boolean hidden, String hiddenReason,
            LocalDateTime createdAt
    ) {}

    public record AdminVehicleDTO(
            Long id, String owner, Long ownerTg, String brand, String model,
            String color, Integer seats, String plateNumber, Boolean verified,
            LocalDateTime createdAt, LocalDateTime verifiedAt
    ) {}

    public record AdminActionDTO(
            Long id, String adminRef, String operator, String action,
            String targetType, Long targetId, String details, LocalDateTime createdAt
    ) {}

    public record UserProfileDTO(
            AdminUserDTO user,
            List<AdminRideDTO> rides,
            List<AdminReviewDTO> reviews,
            List<AdminReportDTO> reports
    ) {}

    // ==================== СТАТИСТИКА ====================

    @GetMapping("/stats")
    public Map<String, Object> stats(@RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        LocalDateTime week = LocalDateTime.now().minusDays(7);
        LocalDateTime day = LocalDateTime.now().minusDays(1);

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("users", userRepository.count());
        m.put("newUsers7d", userRepository.countByCreatedAtAfter(week));
        m.put("active", userRepository.countByStatus(UserStatus.ACTIVE));
        m.put("restricted", userRepository.countByStatus(UserStatus.RESTRICTED));
        m.put("banned", userRepository.countByStatus(UserStatus.BANNED));
        m.put("activeRides", rideRequestRepository.countByStatus(RideStatus.ACTIVE));
        m.put("matchedRides", rideRequestRepository.countByStatus(RideStatus.MATCHED));
        m.put("completedRides", rideRequestRepository.countByStatus(RideStatus.COMPLETED));
        m.put("rides24h", rideRequestRepository.countByCreatedAtAfter(day));
        m.put("newReports", reportRepository.findByStatus(ReportStatus.NEW, PageRequest.of(0, 1)).getTotalElements());
        m.put("disputes", matchRepository.findByStatus(MatchStatus.DISPUTED, PageRequest.of(0, 1)).getTotalElements());
        m.put("newSupport", supportMessageRepository.countByStatus("NEW"));
        m.put("unansweredSupport", supportMessageRepository.countByStatusAndAdminReplyIsNull("NEW"));
        m.put("verifiedVehicles", vehicleRepository.countByVerifiedTrue());
        return m;
    }

    // ==================== ПОЛЬЗОВАТЕЛИ ====================

    @GetMapping("/users")
    public PageDTO<AdminUserDTO> users(@RequestParam(required = false) String q,
                                       @RequestParam(required = false) String status,
                                       @RequestParam(defaultValue = "0") int page,
                                       @RequestParam(defaultValue = "20") int size,
                                       @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        Pageable pageable = PageRequest.of(page, size);
        Page<User> result;

        if (status != null && !status.isBlank()) {
            result = userRepository.findByStatus(UserStatus.valueOf(status.toUpperCase()), pageable);
        } else if (q != null && !q.isBlank()) {
            try {
                Long tgId = Long.parseLong(q.trim());
                List<User> found = userRepository.findByTelegramId(tgId).map(List::of).orElse(List.of());
                result = new PageImpl<>(found, pageable, found.size());
            } catch (NumberFormatException e) {
                result = userRepository.findByFirstNameContainingIgnoreCaseOrUsernameContainingIgnoreCase(q, q, pageable);
            }
        } else {
            result = userRepository.findAllByOrderByCreatedAtDesc(pageable);
        }

        return toPage(result.map(this::toUserDTO));
    }

    private AdminUserDTO toUserDTO(User u) {
        Vehicle v = (u.getRole() == Role.DRIVER)
                ? vehicleRepository.findFirstByOwnerIdOrderByCreatedAtDesc(u.getId())
                : null;
        return new AdminUserDTO(
                u.getId(), u.getTelegramId(), name(u), u.getUsername(),
                u.getStatus() == null ? "ACTIVE" : u.getStatus().name(),
                u.getRating(), u.getTripCount(), u.getNoShowCount(),
                u.getPhone(), Boolean.TRUE.equals(u.getPhoneVerified()),
                u.getRole() != null ? u.getRole().name() : null,
                v != null ? v.getBrand() : null,
                v != null ? v.getModel() : null,
                v != null ? v.getColor() : null,
                v != null ? v.getSeats() : null,
                u.getAboutMe(), u.getBanReason(), u.getBannedAt(), u.getCreatedAt()
        );
    }

    @GetMapping("/users/{telegramId}/profile")
    public Map<String, Object> userProfile(@PathVariable Long telegramId,
                                           @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        User user = userRepository.findByTelegramId(telegramId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Пользователь не найден"));

        Vehicle v = (user.getRole() == Role.DRIVER)
                ? vehicleRepository.findFirstByOwnerIdOrderByCreatedAtDesc(user.getId())
                : null;

        List<RideRequest> rides = rideRequestRepository.findByUserId(user.getId());
        List<Report> reports = reportRepository.findByStatusOrderByCreatedAtDesc(ReportStatus.NEW).stream()
                .filter(r -> r.getReported().getId().equals(user.getId()) || r.getReporter().getId().equals(user.getId()))
                .toList();

        Map<String, Object> result = new HashMap<>();
        result.put("id", user.getId());
        result.put("telegramId", user.getTelegramId());
        result.put("name", name(user));
        result.put("username", user.getUsername() != null ? user.getUsername() : "");
        result.put("status", user.getStatus() != null ? user.getStatus().name() : "ACTIVE");
        result.put("rating", user.getRating());
        result.put("tripCount", user.getTripCount() != null ? user.getTripCount() : 0);
        result.put("noShowCount", user.getNoShowCount());
        result.put("phone", user.getPhone() != null ? user.getPhone() : "");
        result.put("phoneVerified", Boolean.TRUE.equals(user.getPhoneVerified()));
        result.put("role", user.getRole() != null ? user.getRole().name() : null);
        result.put("vehicleBrand", v != null ? v.getBrand() : null);
        result.put("vehicleModel", v != null ? v.getModel() : null);
        result.put("vehicleColor", v != null ? v.getColor() : null);
        result.put("vehicleSeats", v != null ? v.getSeats() : null);
        result.put("aboutMe", user.getAboutMe() != null ? user.getAboutMe() : "");
        result.put("ridesCount", rides.size());
        result.put("reportsCount", reports.size());
        return result;
    }

    /** Только поездки пользователя. */
    @GetMapping("/users/{telegramId}/rides")
    public List<AdminRideDTO> userRides(@PathVariable Long telegramId,
                                        @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        User u = userRepository.findByTelegramId(telegramId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Пользователь не найден"));
        return rideRequestRepository.findByUserId(u.getId()).stream()
                .sorted(Comparator.comparing(RideRequest::getCreatedAt).reversed())
                .map(this::toRideDTO)
                .toList();
    }

    /** Смена статуса: ACTIVE / RESTRICTED / BANNED. */
    @PostMapping("/users/{id}/status")
    public Map<String, Object> setUserStatus(@PathVariable Long id,
                                             @RequestParam String status,
                                             @RequestParam(required = false) String reason,
                                             @RequestParam(required = false) String operator,
                                             @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        UserStatus st;
        try { st = UserStatus.valueOf(status.toUpperCase()); }
        catch (Exception e) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Неверный статус"); }

        User u = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));

        u.setBanReason(reason);
        u.setBannedAt(st == UserStatus.BANNED ? LocalDateTime.now() : null);
        userRepository.save(u);

        safetyService.setModerationStatus(id, st);

        log(token, operator, "SET_" + st.name(), "USER", u.getTelegramId(), reason);
        return Map.of("ok", true, "status", st.name());
    }

    // ==================== ЖАЛОБЫ ====================

    @GetMapping("/reports")
    public PageDTO<AdminReportDTO> reports(@RequestParam(defaultValue = "NEW") String status,
                                           @RequestParam(defaultValue = "0") int page,
                                           @RequestParam(defaultValue = "20") int size,
                                           @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        ReportStatus st;
        try { st = ReportStatus.valueOf(status.toUpperCase()); }
        catch (Exception e) { st = ReportStatus.NEW; }
        Page<Report> p = reportRepository.findByStatusOrderByCreatedAtDesc(st, PageRequest.of(page, size));
        return toPage(p.map(this::toReportDTO));
    }

    private AdminReportDTO toReportDTO(Report r) {
        return new AdminReportDTO(
                r.getId(),
                name(r.getReporter()), r.getReporter().getTelegramId(),
                name(r.getReported()), r.getReported().getTelegramId(),
                r.getReason(), r.getDetails(),
                r.getStatus().name(),
                r.getReported().getStatus() == null ? "ACTIVE" : r.getReported().getStatus().name(),
                r.getCreatedAt(), r.getResolvedAt(), r.getResolutionNote()
        );
    }

    /** decision: BAN / RESTRICT / DISMISS. */
    @PostMapping("/reports/{id}/resolve")
    public Map<String, Object> resolveReport(@PathVariable Long id,
                                             @RequestParam String decision,
                                             @RequestParam(required = false) String note,
                                             @RequestParam(required = false) String operator,
                                             @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        Report report = reportRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));

        User target = report.getReported();
        User reporter = report.getReporter();

        switch (decision.toUpperCase()) {
            case "BAN" -> {
                target.setBanReason(report.getReason());
                target.setBannedAt(LocalDateTime.now());
                userRepository.save(target);
                safetyService.setModerationStatus(target.getId(), UserStatus.BANNED);
                report.setStatus(ReportStatus.REVIEWED);
                telegramBotService.sendMessageWithAppButton(reporter.getChatId(),
                        "✅ Ваша жалоба на <b>" + esc(name(target)) + "</b> рассмотрена. Нарушитель заблокирован.");
            }
            case "RESTRICT" -> {
                safetyService.setModerationStatus(target.getId(), UserStatus.RESTRICTED);
                report.setStatus(ReportStatus.REVIEWED);
                telegramBotService.sendMessageWithAppButton(reporter.getChatId(),
                        "✅ Жалоба рассмотрена. На пользователя наложены ограничения до проверки.");
            }
            default -> {
                safetyService.setModerationStatus(target.getId(), UserStatus.ACTIVE);
                report.setStatus(ReportStatus.DISMISSED);
                telegramBotService.sendMessageWithAppButton(reporter.getChatId(),
                        "ℹ️ Ваша жалоба рассмотрена и отклонена модератором.");
            }
        }
        report.setResolvedAt(LocalDateTime.now());
        report.setResolutionNote(note);
        reportRepository.save(report);

        log(token, operator, "RESOLVE_" + decision.toUpperCase(), "REPORT", id,
                "target tg=" + target.getTelegramId() + "; " + (note != null ? note : ""));
        return Map.of("ok", true);
    }

    // ==================== СПОРЫ ====================

    @GetMapping("/disputes")
    public PageDTO<AdminDisputeDTO> disputes(@RequestParam(defaultValue = "0") int page,
                                             @RequestParam(defaultValue = "20") int size,
                                             @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        Page<Match> p = matchRepository.findByStatus(MatchStatus.DISPUTED, PageRequest.of(page, size));
        return toPage(p.map(this::toDisputeDTO));
    }

    private AdminDisputeDTO toDisputeDTO(Match m) {
        RideRequest ride = m.getRideRequest();
        return new AdminDisputeDTO(
                m.getId(), ride.getId(),
                name(ride.getUser()), ride.getUser().getTelegramId(),
                name(m.getResponder()), m.getResponder().getTelegramId(),
                ride.getRole() == Role.DRIVER,
                m.getDriverOutcome() == null ? null : m.getDriverOutcome().name(),
                m.getPassengerOutcome() == null ? null : m.getPassengerOutcome().name(),
                geocoding.addressOf(ride.getFromLocation().getY(), ride.getFromLocation().getX()),
                geocoding.addressOf(ride.getToLocation().getY(), ride.getToLocation().getX()),
                ride.getDepartureTime(),
                ride.getStatus().name()
        );
    }

    /** Переписка сторон спора. */
    @GetMapping("/disputes/{matchId}/messages")
    public List<Map<String, Object>> disputeMessages(@PathVariable Long matchId,
                                                     @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        Match m = matchRepository.findById(matchId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        Long ownerTg = m.getRideRequest().getUser().getTelegramId();

        List<Map<String, Object>> out = new ArrayList<>();
        for (Message msg : messageRepository.findByMatchIdOrderByCreatedAtAsc(matchId)) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", msg.getId());
            row.put("sender", name(msg.getSender()));
            row.put("senderTg", msg.getSender().getTelegramId());
            row.put("isOwner", msg.getSender().getTelegramId().equals(ownerTg));
            row.put("text", msg.getText());
            row.put("createdAt", msg.getCreatedAt());
            out.add(row);
        }
        return out;
    }

    /** decision: DRIVER / PASSENGER / VOID. */
    @PostMapping("/disputes/{matchId}/resolve")
    public Map<String, Object> resolveDispute(@PathVariable Long matchId,
                                              @RequestParam String decision,
                                              @RequestParam(required = false) String operator,
                                              @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        matchService.resolveDispute(matchId, decision.toUpperCase());
        log(token, operator, "RESOLVE_DISPUTE", "MATCH", matchId, decision.toUpperCase());
        return Map.of("ok", true);
    }

    // ==================== ПОДДЕРЖКА ====================

    @GetMapping("/support")
    public PageDTO<AdminSupportDTO> support(@RequestParam(defaultValue = "NEW") String status,
                                            @RequestParam(defaultValue = "0") int page,
                                            @RequestParam(defaultValue = "20") int size,
                                            @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        Page<SupportMessage> p;
        if ("ALL".equalsIgnoreCase(status)) {
            p = supportMessageRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(page, size));
        } else {
            p = supportMessageRepository.findByStatus(status.toUpperCase(), PageRequest.of(page, size));
        }
        return toPage(p.map(s -> new AdminSupportDTO(
                s.getId(), s.getUserTelegramId(),
                userRepository.findByTelegramId(s.getUserTelegramId()).map(this::name).orElse("—"),
                s.getTopic(), s.getMessage(), s.getStatus(), s.getCreatedAt(),
                s.getAdminReply(), s.getRepliedAt()
        )));
    }

    /** Ответ модератора: сохраняем и отправляем в чат бота. */
    @PostMapping("/support/{id}/reply")
    public Map<String, Object> replySupport(@PathVariable Long id,
                                            @RequestBody Map<String, String> body,
                                            @RequestParam(required = false) String operator,
                                            @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        String reply = body.get("reply");
        if (reply == null || reply.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Пустой ответ");
        }
        SupportMessage s = supportMessageRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));

        s.setAdminReply(reply);
        s.setRepliedAt(LocalDateTime.now());
        if ("true".equalsIgnoreCase(body.getOrDefault("close", "false"))) {
            s.setStatus("RESOLVED");
        }
        supportMessageRepository.save(s);

        userRepository.findByTelegramId(s.getUserTelegramId()).ifPresent(u -> {
            if (u.getChatId() != null) {
                telegramBotService.sendMessageWithAppButton(u.getChatId(),
                        "💬 Ответ поддержки по обращению «" + esc(s.getTopic()) + "»:\n\n" + esc(reply));
            }
        });

        log(token, operator, "REPLY_SUPPORT", "SUPPORT", id, reply.length() > 100 ? reply.substring(0, 100) : reply);
        return Map.of("ok", true, "status", s.getStatus());
    }

    // ==================== ЗАЯВКИ ====================

    @GetMapping("/rides")
    public PageDTO<AdminRideDTO> rides(@RequestParam(required = false) String status,
                                       @RequestParam(defaultValue = "0") int page,
                                       @RequestParam(defaultValue = "20") int size,
                                       @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        Page<RideRequest> p;
        if (status != null && !status.isBlank()) {
            try { p = rideRequestRepository.findByStatus(RideStatus.valueOf(status.toUpperCase()), PageRequest.of(page, size)); }
            catch (Exception e) { p = rideRequestRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(page, size)); }
        } else {
            p = rideRequestRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(page, size));
        }
        return toPage(p.map(this::toRideDTO));
    }

    private AdminRideDTO toRideDTO(RideRequest r) {
        return new AdminRideDTO(
                r.getId(), r.getRole().name(),
                name(r.getUser()), r.getUser().getTelegramId(),
                geocoding.addressOf(r.getFromLocation().getY(), r.getFromLocation().getX()),
                geocoding.addressOf(r.getToLocation().getY(), r.getToLocation().getX()),
                r.getFromLocation().getY(), r.getFromLocation().getX(),
                r.getToLocation().getY(), r.getToLocation().getX(),
                r.getDepartureTime(), r.getStatus().name(),
                r.getPassengerCount(), r.getAvailableSeats(), r.getPricePerSeat(),
                r.getNote(), r.getCreatedAt()
        );
    }

    /** Принудительная отмена любой заявки модератором. */
    @PostMapping("/rides/{id}/cancel")
    public Map<String, Object> cancelRide(@PathVariable Long id,
                                          @RequestParam(required = false) String operator,
                                          @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        RideRequest r = rideRequestRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        User owner = r.getUser();
        r.setStatus(RideStatus.CANCELLED);
        rideRequestRepository.save(r);

        if (owner.getChatId() != null) {
            telegramBotService.sendMessageWithAppButton(owner.getChatId(),
                    "⚠️ Ваша заявка отменена модератором (нарушение правил сервиса).");
        }
        log(token, operator, "CANCEL_RIDE", "RIDE", id, "owner tg=" + owner.getTelegramId());
        return Map.of("ok", true);
    }

    // ==================== ОТЗЫВЫ ====================

    @GetMapping("/reviews")
    public PageDTO<AdminReviewDTO> reviews(@RequestParam(defaultValue = "0") int page,
                                           @RequestParam(defaultValue = "20") int size,
                                           @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        Page<Review> p = reviewRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(page, size));
        return toPage(p.map(this::toReviewDTO));
    }

    private AdminReviewDTO toReviewDTO(Review r) {
        return new AdminReviewDTO(
                r.getId(),
                name(r.getReviewer()), r.getReviewer().getTelegramId(),
                name(r.getReviewed()), r.getReviewed().getTelegramId(),
                r.getRating(), r.getComment(),
                Boolean.TRUE.equals(r.getHidden()), r.getHiddenReason(),
                r.getCreatedAt()
        );
    }

    @PostMapping("/reviews/{id}/hide")
    public Map<String, Object> hideReview(@PathVariable Long id,
                                          @RequestParam(required = false) String reason,
                                          @RequestParam(required = false) String operator,
                                          @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        Review r = reviewRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        r.setHidden(true);
        r.setHiddenReason(reason);
        r.setHiddenAt(LocalDateTime.now());
        reviewRepository.save(r);
        log(token, operator, "HIDE_REVIEW", "REVIEW", id, reason);
        return Map.of("ok", true);
    }

    @PostMapping("/reviews/{id}/unhide")
    public Map<String, Object> unhideReview(@PathVariable Long id,
                                            @RequestParam(required = false) String operator,
                                            @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        Review r = reviewRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        r.setHidden(false);
        r.setHiddenReason(null);
        r.setHiddenAt(null);
        reviewRepository.save(r);
        log(token, operator, "UNHIDE_REVIEW", "REVIEW", id, null);
        return Map.of("ok", true);
    }

    // ==================== АВТО ====================

    @GetMapping("/vehicles")
    public PageDTO<AdminVehicleDTO> vehicles(@RequestParam(defaultValue = "0") int page,
                                             @RequestParam(defaultValue = "20") int size,
                                             @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        Page<Vehicle> p = vehicleRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(page, size));
        return toPage(p.map(v -> new AdminVehicleDTO(
                v.getId(), name(v.getOwner()), v.getOwner().getTelegramId(),
                v.getBrand(), v.getModel(), v.getColor(), v.getSeats(), v.getPlateNumber(),
                Boolean.TRUE.equals(v.getVerified()), v.getCreatedAt(), v.getVerifiedAt()
        )));
    }

    @PostMapping("/vehicles/{id}/verify")
    public Map<String, Object> verifyVehicle(@PathVariable Long id,
                                             @RequestParam(defaultValue = "true") boolean value,
                                             @RequestParam(required = false) String operator,
                                             @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        Vehicle v = vehicleRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        v.setVerified(value);
        v.setVerifiedAt(value ? LocalDateTime.now() : null);
        vehicleRepository.save(v);

        if (value && v.getOwner().getChatId() != null) {
            telegramBotService.sendMessageWithAppButton(v.getOwner().getChatId(),
                    "✅ Ваш автомобиль <b>" + esc(v.getBrand()) + " " + esc(v.getModel()) + "</b> проверен модератором. " +
                            "Пассажиры видят значок доверия в вашей заявке.");
        }
        log(token, operator, value ? "VERIFY_VEHICLE" : "UNVERIFY_VEHICLE", "VEHICLE", id,
                v.getBrand() + " " + v.getModel());
        return Map.of("ok", true, "verified", value);
    }

    // ==================== ЖУРНАЛ ====================

    @GetMapping("/actions")
    public PageDTO<AdminActionDTO> actions(@RequestParam(defaultValue = "0") int page,
                                           @RequestParam(defaultValue = "50") int size,
                                           @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        Page<AdminAction> p = adminActionRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(page, size));
        return toPage(p.map(a -> new AdminActionDTO(
                a.getId(), a.getAdminRef(), a.getOperator(), a.getAction(),
                a.getTargetType(), a.getTargetId(), a.getDetails(), a.getCreatedAt()
        )));
    }

    // ==================== РАССЫЛКА ====================

    public record BroadcastRequest(String text, String segment) {}

    @PostMapping("/broadcast")
    public Map<String, Object> broadcast(@RequestBody BroadcastRequest req,
                                         @RequestParam(required = false) String operator,
                                         @RequestHeader(value = "X-Admin-Token", required = false) String token) {
        check(token);
        if (req.text() == null || req.text().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Пустой текст");
        }

        List<User> targets = userRepository.findAll().stream()
                .filter(u -> u.getChatId() != null)
                .filter(u -> u.getStatus() == UserStatus.ACTIVE)
                .filter(u -> switch (req.segment() == null ? "ALL" : req.segment().toUpperCase()) {
                    case "DRIVER" -> u.getRole() == Role.DRIVER;
                    case "PASSENGER" -> u.getRole() == Role.PASSENGER;
                    default -> true;
                })
                .limit(1000)
                .toList();

        int total = targets.size();
        String text = req.text();
        broadcastExecutor.submit(() -> {
            int sent = 0;
            for (User u : targets) {
                try {
                    telegramBotService.sendMessageWithAppButton(u.getChatId(), text);
                    sent++;
                    Thread.sleep(40);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    break;
                } catch (Exception ignored) { }
            }
            System.out.println("BROADCAST done: " + sent + "/" + total);
        });

        log(token, operator, "BROADCAST", "USER", null,
                "segment=" + req.segment() + "; count=" + total + "; text=" + text.substring(0, Math.min(80, text.length())));
        return Map.of("ok", true, "started", total);
    }

    // ==================== УТИЛИТЫ ====================

    private <T> PageDTO<T> toPage(Page<T> p) {
        return new PageDTO<>(p.getContent(), p.getNumber(), p.getSize(), p.getTotalElements(), p.getTotalPages());
    }
}