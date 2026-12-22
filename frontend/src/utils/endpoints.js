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
  GEAR_GROUPS: {
    LIST: "/gear-groups",
    DETAIL: (id) => `/gear-groups/${id}`,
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
    REPORT: "/bookings/report",
    DETAIL: (id) => `/bookings/${id}`,
    TRACK: (code) => `/bookings/track/${code}`,
  },
  SETTINGS: {
    GET: "/settings",
    UPDATE: "/settings",
  },
};
