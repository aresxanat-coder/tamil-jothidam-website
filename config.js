// AI support endpoint. Leave empty to turn AI support off.
// The server holds the AI API key and returns {"answer": "..."}.
const AI_ENDPOINT = "";

// Account server for forgot password and social login (Google, Facebook, Microsoft, Apple ID).
// Leave empty to turn these off. Routes the server must provide:
//   POST {AUTH_ENDPOINT}/forgot   body {mobile}             -> sends a reset code
//   POST {AUTH_ENDPOINT}/reset    body {mobile, code, password}
//   GET  {AUTH_ENDPOINT}/oauth/{provider}?return=URL        -> provider login, then redirects to URL#token=...
//   GET  {AUTH_ENDPOINT}/me       header Authorization: Bearer token -> {id, name}
const AUTH_ENDPOINT = "";
