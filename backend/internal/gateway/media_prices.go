package gateway

import (
	"context"
	"encoding/json"
	"math"
	"net/http"
	"strings"

	"github.com/mydisha/keirouter/backend/internal/connectors"
	"github.com/mydisha/keirouter/backend/internal/core"
)

// Media models have no per-token price, so the admin sets a price per request
// (per image for image generation). Without one a request costs nothing and
// never touches a key's spend budget.

const mediaPricesPrefix = "request_prices_" // + provider id; value: model -> nanodollars

// maxMediaPriceUSD guards against typos; no single request costs this much.
const maxMediaPriceUSD = 1000

// pricedKinds are the service kinds billed per request. Chat and embeddings are
// billed per token.
var pricedKinds = []core.ServiceKind{
	core.ServiceImage, core.ServiceVideo, core.ServiceTTS, core.ServiceSTT,
	core.ServiceSearch, core.ServiceFetch,
}

func (s *Server) loadMediaPrices(ctx context.Context, provider string) map[string]int64 {
	prices := map[string]int64{}
	if s.settings == nil {
		return prices
	}
	if raw, err := s.settings.Get(ctx, mediaPricesPrefix+provider); err == nil && raw != "" {
		if err := json.Unmarshal([]byte(raw), &prices); err != nil {
			s.log.Error("media prices: unreadable setting", "provider", provider, "err", err)
		}
	}
	return prices
}

type mediaPrice struct {
	ID       string  `json:"id"`
	Kind     string  `json:"kind"`
	Name     string  `json:"name"`
	Provider string  `json:"provider"`
	PriceUSD float64 `json:"price_usd"`
}

// adminListMediaPrices lists every connected per-request model with its price.
func (s *Server) adminListMediaPrices(w http.ResponseWriter, r *http.Request) {
	usable := s.usableModelProviders(r.Context(), adminTenant)
	loaded := map[string]map[string]int64{}
	out := []mediaPrice{}
	for _, kind := range pricedKinds {
		for _, pm := range connectors.ModelsByKind(kind) {
			if !usable[pm.Provider] {
				continue
			}
			prices, ok := loaded[pm.Provider]
			if !ok {
				prices = s.loadMediaPrices(r.Context(), pm.Provider)
				loaded[pm.Provider] = prices
			}
			out = append(out, mediaPrice{
				ID: pm.Provider + "/" + pm.Model.ID, Kind: string(kind), Name: pm.Model.Name,
				Provider: pm.Provider, PriceUSD: float64(prices[pm.Model.ID]) / 1e9,
			})
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"models": out})
}

// adminSetMediaPrice stores one model's price; 0 removes it.
func (s *Server) adminSetMediaPrice(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ID       string  `json:"id"`
		PriceUSD float64 `json:"price_usd"`
	}
	if !decodeJSON(w, r, &body) {
		return
	}
	provider, model, ok := strings.Cut(body.ID, "/")
	if !ok || provider == "" || model == "" {
		writeError(w, http.StatusBadRequest, "id must be provider/model")
		return
	}
	if body.PriceUSD < 0 || body.PriceUSD > maxMediaPriceUSD {
		writeError(w, http.StatusBadRequest, "price_usd must be between 0 and 1000")
		return
	}
	if s.settings == nil {
		writeError(w, http.StatusInternalServerError, "settings not configured")
		return
	}
	prices := s.loadMediaPrices(r.Context(), provider)
	if nanos := int64(math.Round(body.PriceUSD * 1e9)); nanos > 0 {
		prices[model] = nanos
	} else {
		delete(prices, model)
	}
	raw, err := json.Marshal(prices)
	if err == nil {
		err = s.settings.Set(r.Context(), mediaPricesPrefix+provider, string(raw))
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, sanitizeError(s.log, err, "internal server error"))
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"id": body.ID, "price_usd": body.PriceUSD})
}
