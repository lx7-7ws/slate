package com.chatclone.user;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class UserSettingsService {

    private final UserSettingsRepository repository;

    @Transactional
    public UserSettingsEntity get(Long userId) {
        return repository.findById(userId)
                .orElseGet(() -> repository.save(UserSettingsEntity.defaults(userId)));
    }

    /** 只给前端的字段（不含内部细节） */
    public Map<String, Object> view(Long userId) {
        UserSettingsEntity s = get(userId);
        return Map.of(
                "readReceipt", s.getReadReceipt() != null && s.getReadReceipt() == 1,
                "searchable", s.getSearchable() == null ? 1 : s.getSearchable(),
                "quietEnabled", s.getQuietEnabled() != null && s.getQuietEnabled() == 1,
                "quietStart", s.getQuietStart() == null ? "23:00" : s.getQuietStart(),
                "quietEnd", s.getQuietEnd() == null ? "08:00" : s.getQuietEnd());
    }

    @Transactional
    public void update(Long userId, Boolean readReceipt, Integer searchable,
                       Boolean quietEnabled, String quietStart, String quietEnd) {
        UserSettingsEntity s = get(userId);
        if (readReceipt != null) s.setReadReceipt(readReceipt ? 1 : 0);
        if (searchable != null) s.setSearchable(searchable);
        if (quietEnabled != null) s.setQuietEnabled(quietEnabled ? 1 : 0);
        if (quietStart != null && quietStart.matches("\\d{2}:\\d{2}")) s.setQuietStart(quietStart);
        if (quietEnd != null && quietEnd.matches("\\d{2}:\\d{2}")) s.setQuietEnd(quietEnd);
        s.setUpdatedAt(LocalDateTime.now());
        repository.save(s);
    }

    public boolean readReceiptOn(Long userId) {
        return get(userId).getReadReceipt() == 1;
    }

    /** 免打扰时段内就不弹通知（消息照常收） */
    public boolean inQuietHours(Long userId) {
        UserSettingsEntity s = get(userId);
        if (s.getQuietEnabled() == null || s.getQuietEnabled() != 1) return false;
        LocalTime now = LocalTime.now();
        LocalTime start = parse(s.getQuietStart(), LocalTime.of(23, 0));
        LocalTime end = parse(s.getQuietEnd(), LocalTime.of(8, 0));
        if (start.equals(end)) return false;
        if (start.isBefore(end)) return !now.isBefore(start) && now.isBefore(end);
        // 跨零点的时段，比如 23:00 - 08:00
        return !now.isBefore(start) || now.isBefore(end);
    }

    private LocalTime parse(String hhmm, LocalTime fallback) {
        try {
            return LocalTime.parse(hhmm);
        } catch (Exception e) {
            return fallback;
        }
    }
}
