
package com.example.RideMate.service;

/*
import com.example.RideMate.dto.GeocodingResult;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.Arrays;
import java.util.List;

@Service
public class NominatimGeocodingService implements GeocodingService {

    private final RestClient restClient;

    public NominatimGeocodingService() {
        this.restClient = RestClient.builder()
                .baseUrl("https://nominatim.openstreetmap.org")
                .defaultHeader("User-Agent", "RideMate/1.0")
                .defaultHeader("Accept-Language", "ru")
                .build();
    }

    @Override
    public List<GeocodingResult> search(String query) {
        NominatimResponse[] response = restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/search")
                        .queryParam("q", query)
                        .queryParam("format", "json")
                        .queryParam("limit", 5)
                        .build())
                .retrieve()
                .body(NominatimResponse[].class);

        if (response == null) {
            return List.of();
        }

        return Arrays.stream(response)
                .map(item -> new GeocodingResult(
                        item.display_name(),
                        Double.parseDouble(item.lat()),
                        Double.parseDouble(item.lon())
                ))
                .toList();
    }

    private record NominatimResponse(
            String display_name,
            String lat,
            String lon
    ) {
    }
}

 */

import com.example.RideMate.dto.GeocodingResult;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class NominatimGeocodingService implements GeocodingService {

    private final RestClient restClient;

    // Кэш: "lat,lon" -> короткий адрес. Чтобы не долбить Nominatim при каждом напоминании.
    private final Map<String, String> addressCache = new ConcurrentHashMap<>();

    public NominatimGeocodingService() {
        this.restClient = RestClient.builder()
                .baseUrl("https://nominatim.openstreetmap.org")
                .defaultHeader("User-Agent", "RideMate/1.0 (support@ridemate.app)")
                .defaultHeader("Accept-Language", "ru")
                .build();
    }

    @Override
    public List<GeocodingResult> search(String query) {
        NominatimResponse[] response = restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/search")
                        .queryParam("q", query)
                        .queryParam("format", "json")
                        .queryParam("limit", 5)
                        .build())
                .retrieve()
                .body(NominatimResponse[].class);

        if (response == null) {
            return List.of();
        }

        return Arrays.stream(response)
                .map(item -> new GeocodingResult(
                        item.display_name(),
                        Double.parseDouble(item.lat()),
                        Double.parseDouble(item.lon())
                ))
                .toList();
    }

    /**
     * Обратное геокодирование: координаты -> короткий адрес.
     * Fallback при ошибке/таймауте — "53.9157, 27.4713".
     * Результат кэшируется, чтобы не превышать лимит Nominatim (1 req/sec).
     */
    public String addressOf(double lat, double lon) {
        String key = String.format("%.4f,%.4f", lat, lon);
        String cached = addressCache.get(key);
        if (cached != null) return cached;

        try {
            NominatimReverseResponse response = restClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/reverse")
                            .queryParam("lat", lat)
                            .queryParam("lon", lon)
                            .queryParam("format", "json")
                            .queryParam("zoom", 14)   // улица + район + город
                            .queryParam("accept-language", "ru")
                            .build())
                    .retrieve()
                    .body(NominatimReverseResponse.class);

            String displayName = response != null ? response.display_name() : null;
            String shortAddr = shorten(displayName);
            String result = shortAddr.isEmpty() ? fallback(lat, lon) : shortAddr;
            addressCache.put(key, result);
            return result;
        } catch (Exception e) {
            System.err.println("Nominatim reverse failed: " + e.getMessage());
            String result = fallback(lat, lon);
            addressCache.put(key, result); // чтобы не долбить повторно при той же паре
            return result;
        }
    }

    /**
     * "улица Папанина, Грушевка, Московский район, Минск, Беларусь"
     * -> "улица Папанина, Грушевка, Минск"
     */
    private String shorten(String displayName) {
        if (displayName == null || displayName.isBlank()) return "";
        String[] parts = displayName.split(",");
        StringBuilder sb = new StringBuilder();
        int taken = 0;
        for (String p : parts) {
            String t = p.trim();
            if (t.isEmpty()) continue;
            // Отбрасываем страну и лишние суффиксы
            if (t.equals("Беларусь") || t.equals("Belarus")
                    || t.equals("Россия") || t.equals("Russia")
                    || t.equals("Казахстан") || t.equals("Kazakhstan")
                    || t.equals("Узбекистан") || t.equals("Uzbekistan")) break;
            if (sb.length() > 0) sb.append(", ");
            sb.append(t);
            if (++taken >= 3) break;
        }
        return sb.toString();
    }

    private String fallback(double lat, double lon) {
        return String.format("%.4f, %.4f", lat, lon);
    }

    private record NominatimResponse(
            String display_name,
            String lat,
            String lon
    ) {}

    private record NominatimReverseResponse(
            String display_name
    ) {}
}
