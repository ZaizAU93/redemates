package com.example.RideMate.repository;

import com.example.RideMate.entity.Match;
import com.example.RideMate.entity.MatchStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface MatchRepository extends JpaRepository<Match, Long> {
    boolean existsByRideRequestIdAndResponderId(Long rideRequestId, Long responderId);
    List<Match> findByRideRequestId(Long rideRequestId);
    List<Match> findByResponderId(Long responderId);
    List<Match> findByRideRequestUserId(Long userId);
    List<Match> findByRideRequestIdAndStatus(Long rideRequestId, MatchStatus status);
    List<Match> findByStatusAndExpiresAtBefore(MatchStatus status, LocalDateTime time);

    @org.springframework.data.jpa.repository.Query(
            "select m from Match m where m.status = 'CONFIRMED' " +
                    "and (m.driverOutcome is not null or m.passengerOutcome is not null) " +
                    "and m.rideRequest.departureTime < :deadline")
    List<Match> findStaleOutcomes(@org.springframework.data.repository.query.Param("deadline") LocalDateTime deadline);

    List<Match> findByStatus(MatchStatus status);


    List<Match> findByStatusInAndRideRequestDepartureTimeBefore(
            List<MatchStatus> statuses, LocalDateTime time);

    Page<Match> findByStatus(MatchStatus status, Pageable pageable);
    List<Match> findByResponderTelegramId(Long telegramId);

    /**
     * CONFIRMED матчи, у которых departureTime уже прошёл (от 1 часа до 7 дней назад)
     * и ни одна сторона ещё не отметила исход — кандидаты на напоминание.
     * outcomeReminderSent = false — чтобы не отправлять повторно.
     */
    @org.springframework.data.jpa.repository.Query(
            "SELECT m FROM Match m " +
                    "WHERE m.status = com.example.RideMate.entity.MatchStatus.CONFIRMED " +
                    "  AND m.driverOutcome IS NULL " +
                    "  AND m.passengerOutcome IS NULL " +
                    "  AND (m.outcomeReminderSent IS NULL OR m.outcomeReminderSent = false) " +
                    "  AND m.rideRequest.departureTime BETWEEN :from AND :to")
    List<Match> findConfirmedWithoutOutcomeBetween(
            @org.springframework.data.repository.query.Param("from") LocalDateTime from,
            @org.springframework.data.repository.query.Param("to") LocalDateTime to);
}
