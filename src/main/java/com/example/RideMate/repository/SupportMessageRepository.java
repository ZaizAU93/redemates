package com.example.RideMate.repository;

import com.example.RideMate.entity.SupportMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
public interface SupportMessageRepository extends JpaRepository<SupportMessage, Long> {

    List<SupportMessage> findAllByOrderByStatusAscCreatedAtDesc();

    long countByStatus(String status);

    @Query("SELECT COUNT(m) FROM SupportMessage m " +
            "WHERE m.userTelegramId = :tid AND m.createdAt > :since")
    long countRecentByUser(@Param("tid") Long telegramId, @Param("since") LocalDateTime since);

    Page<SupportMessage> findByStatus(String status, Pageable pageable);
    Page<SupportMessage> findAllByOrderByCreatedAtDesc(Pageable pageable);
    long countByStatusAndAdminReplyIsNull(String status);
}
