package gateway

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestE2E_KeyHolderGetsCLIToolSnippets(t *testing.T) {
	h := newE2E(t, openAIUpstream())
	get := func(auth string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodGet, "/v1/cli-tools?model=openai/gpt-4o", nil)
		req.Host = "router.example.test"
		if auth != "" {
			req.Header.Set("Authorization", "Bearer "+auth)
		}
		rec := httptest.NewRecorder()
		h.handler.ServeHTTP(rec, req)
		return rec
	}

	require.Equal(t, http.StatusUnauthorized, get("").Code)

	rec := get(h.apiKey)
	require.Equal(t, http.StatusOK, rec.Code)
	var out struct {
		BaseURL        string           `json:"base_url"`
		KeyPlaceholder string           `json:"key_placeholder"`
		Tools          []cliToolSnippet `json:"tools"`
	}
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &out))
	require.Equal(t, "http://router.example.test/v1", out.BaseURL)
	require.NotEmpty(t, out.Tools)
	require.Contains(t, out.Tools[0].Snippet, "openai/gpt-4o")
	require.Contains(t, out.Tools[0].Snippet, out.KeyPlaceholder)
	require.NotContains(t, rec.Body.String(), h.apiKey, "the key is filled in by the browser only")
}
