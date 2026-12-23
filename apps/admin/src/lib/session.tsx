"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { MeView } from "@quantum-access/api-client";
import { api, ApiError, get, qa } from "./api";

export function useMe() {
  return useQuery<MeView | null>({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await get(() => api.GET("/api/v1/me"));
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 60_000,
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return async () => {
    await qa.logout();
    qc.clear();
    window.location.assign("/login");
  };
}
