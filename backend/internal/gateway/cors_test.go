package gateway

import (
	"net/http"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/mydisha/keirouter/backend/internal/config"
)

// Browser apps send headers we cannot enumerate (SDK telemetry, user-agent,
// anthropic-dangerous-direct-browser-access). The preflight must accept them.
func TestCORSPreflightAllowsClientHeaders(t *testing.T) {
	srv := newAuthGateway(t, config.Default())

	for _, headers := range []string{
		"authorization,content-type,user-agent",
		"anthropic-dangerous-direct-browser-access,anthropic-version,content-type,x-api-key",
		"authorization,content-type,x-stainless-os",
	} {
		req, err := http.NewRequest(http.MethodOptions, srv.URL+"/v1/chat/completions", nil)
		require.NoError(t, err)
		req.Header.Set("Origin", "https://app.example")
		req.Header.Set("Access-Control-Request-Method", http.MethodPost)
		req.Header.Set("Access-Control-Request-Headers", headers)

		res, err := http.DefaultClient.Do(req)
		require.NoError(t, err)
		require.NoError(t, res.Body.Close())

		require.Equal(t, "*", res.Header.Get("Access-Control-Allow-Origin"), headers)
		require.Empty(t, res.Header.Get("Access-Control-Allow-Credentials"), headers)
	}
}
