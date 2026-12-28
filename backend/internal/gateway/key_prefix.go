package gateway

import (
	"context"
	"errors"
	"net/http"

	"github.com/mydisha/keirouter/backend/internal/crypto"
	"github.com/mydisha/keirouter/backend/internal/guardrails/pii"
	"github.com/mydisha/keirouter/backend/internal/identity"
)

func (s *Server) adminGetKeyPrefix(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"prefix": s.identity.KeyPrefix(r.Context())})
}

func (s *Server) adminUpdateKeyPrefix(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Prefix string `json:"prefix"`
	}
	if !decodeJSON(w, r, &body) {
		return
	}
	if err := s.identity.SetKeyPrefix(r.Context(), body.Prefix); err != nil {
		if errors.Is(err, identity.ErrInvalidKeyPrefix) {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, sanitizeError(s.log, err, "could not save the key prefix"))
		return
	}
	pii.SetKeyPrefixes(s.identity.KeyPrefixes(r.Context()))
	s.adminGetKeyPrefix(w, r)
}

// keyPrefixes are the prefixes to recognize when masking a key.
func (s *Server) keyPrefixes(ctx context.Context) []string {
	if s.identity == nil {
		return []string{crypto.KeyPrefix}
	}
	return s.identity.KeyPrefixes(ctx)
}

// cliKeyExample stands in for the API key in manual-setup snippets.
func (s *Server) cliKeyExample(ctx context.Context) string {
	if s.identity == nil {
		return cliKeyPlaceholder
	}
	return s.identity.KeyPrefix(ctx) + "YOUR_API_KEY"
}
