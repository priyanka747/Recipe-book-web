// SERVICE layer: the only place that knows how this platform talks to the
// backend. Swap this module (REST, Capacitor plugin, another host) and the
// models, controllers and views stay unchanged.
export { api, type ApiResponse, type ApiRequest } from "../api";

const TOKEN_KEY = "rb-token";
export const sessionStore = {
  get: () => localStorage.getItem(TOKEN_KEY) ?? "",
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};
