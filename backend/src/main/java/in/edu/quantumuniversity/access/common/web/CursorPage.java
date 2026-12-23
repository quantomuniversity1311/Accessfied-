package in.edu.quantumuniversity.access.common.web;

import java.util.List;

/** Keyset page (scan history, reports, audit). nextCursor is null on the last page. */
public record CursorPage<T>(List<T> items, String nextCursor) {}
