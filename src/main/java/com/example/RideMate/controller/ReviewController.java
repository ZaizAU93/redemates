package com.example.RideMate.controller;

import com.example.RideMate.service.ReviewService;
import com.example.RideMate.service.TelegramAuthService;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/reviews")
@CrossOrigin
public class ReviewController {

    private final ReviewService reviewService;
    private final TelegramAuthService authService;

    public ReviewController(ReviewService reviewService, TelegramAuthService authService) {
        this.reviewService = reviewService;
        this.authService = authService;
    }

    /** Оставить отзыв — только аутентифицированному участнику поездки. */
    @PostMapping
    public void createReview(@RequestBody CreateReviewRequest request,
                             @RequestHeader("X-Telegram-Init-Data") String initData) {
        Long reviewerId = authService.authenticate(initData);
        reviewService.createReview(
                request.rideRequestId(), reviewerId,
                request.reviewedTelegramId(), request.rating(), request.comment());
    }

    /** ПУБЛИЧНО: отзывы О человеке. Без аутентификации — иначе в тест-режиме 400. */
    @GetMapping("/about")
    public List<Map<String, Object>> getReviewsAbout(@RequestParam Long telegramId) {
        return reviewService.getReviewsAbout(telegramId);
    }

    /** Совместимость со старым вызовом фронта — тот же смысл, что /about. Тоже публично. */
    @GetMapping("/user/{telegramId}")
    public List<Map<String, Object>> getUserReviews(@PathVariable Long telegramId) {
        return reviewService.getReviewsAbout(telegramId);
    }

    /** Вторая сторона поездки — приватно, нужна личность. */
    @GetMapping("/counterparty/{rideRequestId}")
    public Long getCounterparty(@PathVariable Long rideRequestId,
                                @RequestHeader("X-Telegram-Init-Data") String initData) {
        Long telegramId = authService.authenticate(initData);
        return reviewService.getCounterparty(rideRequestId, telegramId);
    }

    public record CreateReviewRequest(Long rideRequestId, Long reviewedTelegramId,
                                      int rating, String comment) {}
}