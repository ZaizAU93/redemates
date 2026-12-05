package com.example.RideMate.entity;

import jakarta.persistence.*;
import lombok.Data;
import java.time.LocalDateTime;

@Entity
@Table(name = "admin_actions")
@Data
public class AdminAction {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "admin_ref")
    private String adminRef;          // хэш токена (8 символов), сам токен не храним

    private String operator;          // необязательное имя модератора из UI

    @Column(name = "action", nullable = false)
    private String action;            // BAN, UNBAN, RESTRICT, RESOLVE_REPORT, RESOLVE_DISPUTE, REPLY_SUPPORT, HIDE_REVIEW, VERIFY_VEHICLE, CANCEL_RIDE, BROADCAST

    @Column(name = "target_type")
    private String targetType;        // USER, REPORT, MATCH, SUPPORT, REVIEW, VEHICLE, RIDE

    @Column(name = "target_id")
    private Long targetId;

    private String details;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();
}