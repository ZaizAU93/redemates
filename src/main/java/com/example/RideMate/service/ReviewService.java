package com.example.RideMate.service;

import com.example.RideMate.entity.*;
import com.example.RideMate.repository.MatchRepository;
import com.example.RideMate.repository.ReviewRepository;
import com.example.RideMate.repository.RideRequestRepository;
import com.example.RideMate.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class ReviewService {

    private final ReviewRepository reviewRepository;
    private final UserRepository userRepository;
    private final RideRequestRepository rideRequestRepository;
    private final MatchRepository matchRepository;

    private final TelegramBotService telegramBotService; // Добавьте поле

    public ReviewService(ReviewRepository reviewRepository,
                         UserRepository userRepository,
                         RideRequestRepository rideRequestRepository,
                         MatchRepository matchRepository,
                         TelegramBotService telegramBotService) { // Добавьте параметр
        this.reviewRepository = reviewRepository;
        this.userRepository = userRepository;
        this.rideRequestRepository = rideRequestRepository;
        this.matchRepository = matchRepository;
        this.telegramBotService = telegramBotService; // Добавьте присваивание
    }

    /**
     * Возвращает telegramId второй стороны поездки — того, кому оставляют отзыв.
     * Отзыв можно оставить только участнику подтверждённой брони.
     */
    @Transactional(readOnly = true)
    public Long getCounterparty(Long rideRequestId, Long reviewerTelegramId) {
        RideRequest rideRequest = rideRequestRepository.findById(rideRequestId)
                .orElseThrow(() -> new RuntimeException("Заявка не найдена"));

        User owner = rideRequest.getUser();
        boolean isOwner = owner.getTelegramId().equals(reviewerTelegramId);

        Match match = null;
        if (rideRequest.getAcceptedMatchId() != null) {
            match = matchRepository.findById(rideRequest.getAcceptedMatchId()).orElse(null);
        }

        // 🔥 ПРОВЕРКА ПО СТАТУСУ МАТЧА, А НЕ ЗАЯВКИ
        // Отзыв доступен, если матч завершён (COMPLETED) или зафиксирован как NO_SHOW
        if (match == null ||
                (match.getStatus() != MatchStatus.COMPLETED &&
                        match.getStatus() != MatchStatus.NO_SHOW_PASSENGER &&
                        match.getStatus() != MatchStatus.NO_SHOW_DRIVER)) {
            throw new RuntimeException("Отзыв можно оставить только после завершения поездки");
        }

        if (isOwner) {
            return match.getResponder().getTelegramId();
        }
        if (match.getResponder().getTelegramId().equals(reviewerTelegramId)) {
            return owner.getTelegramId();
        }
        throw new RuntimeException("Вы не участвовали в этой поездке");
    }

    @Transactional
    public void createReview(Long rideRequestId, Long reviewerTelegramId,
                             Long reviewedTelegramId, int rating, String comment) {
        User reviewer = userRepository.findByTelegramId(reviewerTelegramId)
                .orElseThrow(() -> new RuntimeException("Пользователь не найден"));
        User reviewed = userRepository.findByTelegramId(reviewedTelegramId)
                .orElseThrow(() -> new RuntimeException("Пользователь не найден"));
        RideRequest rideRequest = rideRequestRepository.findById(rideRequestId)
                .orElseThrow(() -> new RuntimeException("Заявка не найдена"));

        if (rating < 1 || rating > 5) {
            throw new RuntimeException("Оценка должна быть от 1 до 5");
        }

        // Участие и вторая сторона — единая проверка
        Long expectedTarget = getCounterparty(rideRequestId, reviewerTelegramId);
        if (!expectedTarget.equals(reviewedTelegramId)) {
            throw new RuntimeException("Можно оценить только собеседника по этой поездке");
        }

        // Один отзыв на заявку от одного участника (плюс ограничение в базе)
        if (reviewRepository.existsByRideRequestIdAndReviewerId(rideRequestId, reviewer.getId())) {
            throw new RuntimeException("Вы уже оставили отзыв по этой поездке");
        }

        Review review = new Review();
        review.setRideRequest(rideRequest);
        review.setReviewer(reviewer);
        review.setReviewed(reviewed);
        review.setRating(rating);
        review.setComment(comment);
        reviewRepository.save(review);

        // Пересчитываем только рейтинг; tripCount меняется только в completeRide
        Double avg = reviewRepository.getAverageRatingByUserId(reviewed.getId());
        if (avg != null) {
            reviewed.setRating(Math.round(avg * 10) / 10.0);
            userRepository.save(reviewed);
        }


        // 🔥 НОВОЕ: Уведомление пользователю, что ему оставили отзыв
        if (reviewed.getChatId() != null) {
            String stars = "⭐".repeat(rating);
            String commentText = (comment != null && !comment.isBlank()) ? "\n«" + comment + "»" : "";

            String msg = (rating >= 4)
                    ? "🙌 " + reviewer.getFirstName() + " оставил вам отзыв: " + stars + commentText
                    : "💬 " + reviewer.getFirstName() + " оставил вам отзыв: " + stars + commentText;

            telegramBotService.sendMessage(reviewed.getChatId(), msg);
        }
    }


    @Transactional(readOnly = true)
    public List<Review> getReviewsForUser(Long telegramId) {
        User user = userRepository.findByTelegramId(telegramId)
                .orElseThrow(() -> new RuntimeException("Пользователь не найден"));
        return reviewRepository.findByReviewed(user);
    }


    /**
     * Отзывы о человеке — для блока отзывов в «Деталях заявки».
     * Возвращает имя автора, оценку, комментарий и дату каждого отзыва.
     */
    /**
     * ПУБЛИЧНО: отзывы О человеке (которые ему поставили другие).
     * Скрытые модератором отзывы не отдаём.
     */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getReviewsAbout(Long reviewedTelegramId) {
        User reviewed = userRepository.findByTelegramId(reviewedTelegramId)
                .orElseThrow(() -> new RuntimeException("Пользователь не найден"));
        return reviewRepository.findByReviewedAndHiddenFalseOrderByCreatedAtDesc(reviewed)
                .stream()
                .map(r -> {
                    Map<String, Object> dto = new LinkedHashMap<>();
                    User author = r.getReviewer();
                    dto.put("authorName", author != null && author.getFirstName() != null
                            ? author.getFirstName() : "Пользователь");
                    dto.put("authorPhotoUrl", author != null ? author.getPhotoUrl() : null);
                    dto.put("rating", r.getRating());
                    dto.put("comment", r.getComment());
                    dto.put("createdAt", r.getCreatedAt());
                    return dto;
                })
                .toList();
    }

}
