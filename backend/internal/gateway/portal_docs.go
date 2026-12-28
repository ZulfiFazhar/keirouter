package gateway

import "net/http"

// handleKeyCLITools serves the CLI setup snippets to an API key holder for the
// portal's docs. The key is left as a placeholder; the browser fills it in.
func (s *Server) handleKeyCLITools(w http.ResponseWriter, r *http.Request) {
	base := s.publicBaseURL(r)
	placeholder := s.cliKeyExample(r.Context())
	writeJSON(w, http.StatusOK, map[string]any{
		"base_url":        base + "/v1",
		"key_placeholder": placeholder,
		"tools":           generateSnippets(base, r.URL.Query().Get("model"), placeholder),
	})
}
