//go:build !darwin && !dragonfly && !freebsd && !linux && !netbsd && !openbsd && !solaris

package pruebaastro

import (
	"context"
	"os"
	"time"
)

// Sin flock, Mkdir es exclusivo. Si murió el dueño, no romper un bloqueo
// posiblemente activo: fallar con la ruta para que se pueda inspeccionar.
func bloquear(ctx context.Context, ruta string) (func() error, error) {
	limite := time.Now().Add(2 * time.Minute)
	for {
		err := os.Mkdir(ruta, 0700)
		if err == nil {
			return func() error { return os.Remove(ruta) }, nil
		}
		if !os.IsExist(err) || time.Now().After(limite) {
			return nil, err
		}
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(50 * time.Millisecond):
		}
	}
}
