"use client";

import { useQuery } from "@tanstack/react-query";
import { api, get } from "@/lib/api";

export function useServices(includeArchived = false) {
  return useQuery({
    queryKey: ["services", { includeArchived }],
    queryFn: () => get(() => api.GET("/api/v1/admin/services", { params: { query: { includeArchived } } })),
  });
}
