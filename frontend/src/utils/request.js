import { api } from "@/utils/api";

export const request = async ({ url, method = "GET", data = null, params = null, headers = {} }) => {
  try {
    const response = await api({
      url,
      method,
      data,
      params,
      headers,
    });
    return response.data;
  } catch (error) {
    const message =
      error.response?.data?.message ||
      error.message ||
      "Terjadi kesalahan pada server";
    throw new Error(message);
  }
};
