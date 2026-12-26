package color_test

import (
	"testing"

	"github.com/vinaycharlie01/excalidraw/backend/internal/domain/color"
	"github.com/vinaycharlie01/excalidraw/backend/internal/paritytest"
)

func orNull(s string, ok bool) any {
	if !ok {
		return nil
	}
	return s
}

func TestParity(t *testing.T) {
	paritytest.Run(t, nil, func(t testing.TB, c paritytest.Case) any {
		s := paritytest.Arg[string](t, c, 0)
		switch c.Fn {
		case "hex":
			return orNull(color.ToHex(s))
		case "dark":
			return color.Dark(s)
		case "undark":
			return color.Undark(s)
		case "alpha":
			return color.WithAlpha(s, paritytest.Arg[float64](t, c, 1))
		case "tests":
			return []bool{color.IsTransparent(s), color.IsOpaque(s), color.IsDark(s, color.DefaultDarkThreshold)}
		case "normalize":
			return orNull(color.NormalizeInput(s))
		case "readable":
			return color.MostReadable(s, paritytest.Arg[[]string](t, c, 1))
		}
		t.Fatalf("unknown function %q", c.Fn)
		return nil
	})
}
