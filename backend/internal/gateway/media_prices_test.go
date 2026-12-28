package gateway

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/mydisha/keirouter/backend/internal/store"
)

func twoImages() http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, `{"created":1,"data":[{"url":"https://example.test/a.png"},{"url":"https://example.test/b.png"}]}`)
	}
}

func (h *e2eHarness) setMediaPrice(t *testing.T, body string) int {
	t.Helper()
	h.gateway.settings = h.db.Settings()
	rec := httptest.NewRecorder()
	h.gateway.adminSetMediaPrice(rec, httptest.NewRequest(http.MethodPost, "/", strings.NewReader(body)))
	return rec.Code
}

const imageBody = `{"model":"openai/gpt-image-1","prompt":"a cat","n":2}`

func TestE2E_MediaPriceIsChargedPerImage(t *testing.T) {
	h := newE2E(t, twoImages())
	require.Equal(t, http.StatusOK, h.setMediaPrice(t, `{"id":"openai/gpt-image-1","price_usd":0.04}`))

	require.Equal(t, http.StatusOK, h.mediaCall(t, "/v1/images/generations", imageBody))

	require.EqualValues(t, 80_000, h.usage(t).CostMicros)
}

func TestE2E_MediaPriceExhaustsTheBudget(t *testing.T) {
	h := newE2E(t, twoImages())
	require.Equal(t, http.StatusOK, h.setMediaPrice(t, `{"id":"openai/gpt-image-1","price_usd":0.04}`))
	require.NoError(t, h.db.Budgets().Create(context.Background(), store.Budget{
		ID: "b1", TenantID: store.DefaultTenantID, ScopeKind: store.ScopeAPIKey, ScopeID: h.keyID,
		LimitMicros: 50_000, Period: "monthly", HardCutoff: true,
		CreatedAt: time.Now(), UpdatedAt: time.Now(),
	}))

	require.Equal(t, http.StatusOK, h.mediaCall(t, "/v1/images/generations", imageBody))
	require.NotEqual(t, http.StatusOK, h.mediaCall(t, "/v1/images/generations", imageBody))
}

func TestE2E_FailedMediaRequestIsNotCharged(t *testing.T) {
	h := newE2E(t, func(w http.ResponseWriter, _ *http.Request) { http.Error(w, `{}`, http.StatusBadRequest) })
	require.Equal(t, http.StatusOK, h.setMediaPrice(t, `{"id":"openai/gpt-image-1","price_usd":0.04}`))

	require.NotEqual(t, http.StatusOK, h.mediaCall(t, "/v1/images/generations", imageBody))

	require.Zero(t, h.usage(t).CostMicros)
}

func TestE2E_ModelListShowsThePriceToTheKeyHolder(t *testing.T) {
	h := newE2E(t, twoImages())
	require.Equal(t, http.StatusOK, h.setMediaPrice(t, `{"id":"openai/gpt-image-1","price_usd":0.04}`))

	req := httptest.NewRequest(http.MethodGet, "/v1/models/image", nil)
	req.Header.Set("Authorization", "Bearer "+h.apiKey)
	rec := httptest.NewRecorder()
	h.handler.ServeHTTP(rec, req)

	require.Contains(t, rec.Body.String(), `"price_per_request_usd":0.04`)
}

func TestE2E_MediaPriceIsListedAndRemovable(t *testing.T) {
	h := newE2E(t, twoImages())
	require.Equal(t, http.StatusBadRequest, h.setMediaPrice(t, `{"id":"openai/gpt-image-1","price_usd":-1}`))
	require.Equal(t, http.StatusOK, h.setMediaPrice(t, `{"id":"openai/gpt-image-1","price_usd":0.04}`))

	list := func() string {
		rec := httptest.NewRecorder()
		h.gateway.adminListMediaPrices(rec, httptest.NewRequest(http.MethodGet, "/", nil))
		return rec.Body.String()
	}
	require.Contains(t, list(), `"id":"openai/gpt-image-1","kind":"image","name":`)
	require.Contains(t, list(), `"price_usd":0.04`)

	require.Equal(t, http.StatusOK, h.setMediaPrice(t, `{"id":"openai/gpt-image-1","price_usd":0}`))
	require.NotContains(t, list(), `"price_usd":0.04`)
}
