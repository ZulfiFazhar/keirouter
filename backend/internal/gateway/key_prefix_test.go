package gateway

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/mydisha/keirouter/backend/internal/crypto"
	"github.com/mydisha/keirouter/backend/internal/identity"
)

func TestAdminKeyPrefix(t *testing.T) {
	s, db := newCustomProviderTestServer(t)
	mk, err := crypto.GenerateMasterKey()
	require.NoError(t, err)
	s.identity = identity.New(db.APIKeys(), crypto.NewKeyLookup(mk))
	s.identity.UseSettings(db.Settings())

	call := func(h http.HandlerFunc, body string) (int, string) {
		rec := httptest.NewRecorder()
		h(rec, httptest.NewRequest(http.MethodPost, "/settings/api-key-prefix", strings.NewReader(body)))
		return rec.Code, rec.Body.String()
	}

	code, body := call(s.adminGetKeyPrefix, "")
	require.Equal(t, http.StatusOK, code)
	require.JSONEq(t, `{"prefix":"kr_"}`, body)

	code, _ = call(s.adminUpdateKeyPrefix, `{"prefix":"nope"}`)
	require.Equal(t, http.StatusBadRequest, code)

	code, body = call(s.adminUpdateKeyPrefix, `{"prefix":"zulvis_"}`)
	require.Equal(t, http.StatusOK, code, body)
	require.JSONEq(t, `{"prefix":"zulvis_"}`, body)
	require.Equal(t, "zulvis_AbC1…7xQ2", maskSecret("zulvis_AbC1dEf2GhI37xQ2", s.identity.KeyPrefixes(t.Context())...))
}
