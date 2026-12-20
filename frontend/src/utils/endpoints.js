export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: "/auth/login",
    REGISTER: "/auth/register",
    PROFILE: "/auth/profile",
  },
  DASHBOARD: {
    STATS: "/dashboard/stats",
  },
  CATEGORIES: {
    LIST: "/categories",
    DETAIL: (id) => `/categories/${id}`,
  },
  GEARS: {
    LIST: "/gears",
    DETAIL: (id) => `/gears/${id}`,
  },
  PRICING: {
    CALCULATE: "/pricing/calculate",
  },
  BOOKINGS: {
    LIST: "/bookings",
    DETAIL: (id) => `/bookings/${id}`,
    TRACK: (code) => `/bookings/track/${code}`,
  },
};
