package in.edu.quantumuniversity.access.common.web;

import java.util.List;

/** Offset page (admin lists). */
public record PageResponse<T>(List<T> items, int page, int size, long total) {}
