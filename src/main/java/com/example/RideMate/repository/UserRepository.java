package com.example.RideMate.repository;

import com.example.RideMate.entity.User;
import com.example.RideMate.entity.UserStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.time.LocalDateTime;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByTelegramId(Long telegramId);
    long countByStatus(UserStatus status);
    List<User> findByFirstNameContainingIgnoreCaseOrUsernameContainingIgnoreCase(String a, String b);
    List<User> findByStatus(UserStatus status);

    // Для пагинации
    Page<User> findAllByOrderByCreatedAtDesc(Pageable pageable);
    Page<User> findByStatus(UserStatus status, Pageable pageable);
    Page<User> findByFirstNameContainingIgnoreCaseOrUsernameContainingIgnoreCase(String a, String b, Pageable pageable);
    long countByCreatedAtAfter(LocalDateTime time);
}