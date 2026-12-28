package pii

import (
	"regexp"
	"strings"
	"sync/atomic"
)

// prefixRecognizer matches this gateway's own API keys under the operator's
// prefixes. It is nil until SetKeyPrefixes is called.
var prefixRecognizer atomic.Pointer[Recognizer]

// SetKeyPrefixes teaches the recognizer the prefixes API keys are issued with.
// The built-in "kr_" stays recognized whatever is passed.
func SetKeyPrefixes(prefixes []string) {
	var quoted, lits []string
	for _, p := range prefixes {
		quoted = append(quoted, regexp.QuoteMeta(p))
		lits = append(lits, strings.ToLower(p))
	}
	if len(quoted) == 0 {
		prefixRecognizer.Store(nil)
		return
	}
	prefixRecognizer.Store(&Recognizer{
		Entity:     EntityAPIKey,
		Pattern:    regexp.MustCompile(`\b(?:` + strings.Join(quoted, "|") + `)[A-Za-z0-9_\-]{32,}`),
		Any:        lits,
		Confidence: 0.95,
	})
}

// recognizers is the built-in catalog plus the operator's key prefixes.
func recognizers() []Recognizer {
	extra := prefixRecognizer.Load()
	if extra == nil {
		return defaultRecognizers
	}
	return append([]Recognizer{*extra}, defaultRecognizers...)
}
