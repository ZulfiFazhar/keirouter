package gateway

import (
	"testing"

	"github.com/stretchr/testify/require"
)

func TestSPACSPAllowsGeneratedMedia(t *testing.T) {
	require.Contains(t, spaCSP([]byte("<html></html>")), "media-src 'self' blob: https:")
}
