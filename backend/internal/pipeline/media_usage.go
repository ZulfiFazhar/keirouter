package pipeline

import (
	"context"
	"time"

	"github.com/mydisha/keirouter/backend/internal/core"
	"github.com/mydisha/keirouter/backend/internal/dispatch"
)

// mediaRecord collects the outcome of one media request so it lands in usage
// records exactly once, like chat does. Without the record the request never
// counts toward a key's budget.
type mediaRecord struct {
	p       *Pipeline
	opts    MediaOptions
	started time.Time
	attempt dispatch.Attempt // last attempt tried; zero when rejected locally
	usage   core.Usage
	units   int // billable units; images for image generation, otherwise 1
}

func (p *Pipeline) startMedia(opts MediaOptions) *mediaRecord {
	return &mediaRecord{p: p, opts: opts, started: time.Now(), units: 1}
}

// done persists the outcome. err points at the caller's named return so a
// deferred call sees the final value.
func (m *mediaRecord) done(ctx context.Context, err *error) {
	attempt := m.attempt
	if attempt.Target.Provider == "" {
		attempt = attemptForTargets(m.opts.Targets)
	}
	status, errorKind := "success", ""
	if *err != nil {
		status, errorKind = terminalStatusAndKind(*err)
	}
	var flat int64
	if *err == nil && m.opts.UnitPrice != nil {
		flat = m.opts.UnitPrice(attempt.Target.Provider, attempt.Target.Model) * int64(m.units)
	}
	elapsed := time.Since(m.started)
	m.p.recordOutcomeWithTTFT(context.WithoutCancel(ctx), core.RequestMetadata{
		RequestID:  m.opts.RequestID,
		ClientKind: m.opts.ClientKind,
		TenantID:   m.opts.TenantID,
		ProjectID:  m.opts.ProjectID,
		APIKeyID:   m.opts.APIKeyID,

		FlatCostNanos: flat,
	}, attempt, m.usage, status, errorKind, false, elapsed, elapsed, 0, nil)
}
