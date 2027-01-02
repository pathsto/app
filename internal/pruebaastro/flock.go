//go:build darwin || dragonfly || freebsd || linux || netbsd || openbsd || solaris

package pruebaastro

import (
	"context"
	"errors"
	"os"

	"golang.org/x/sys/unix"
)

func bloquear(ctx context.Context, ruta string) (func() error, error) {
	for ctx.Err() == nil {
		f, err := os.OpenFile(ruta, os.O_CREATE|os.O_RDWR, 0600)
		if err != nil {
			return nil, err
		}
		if err := unix.Flock(int(f.Fd()), unix.LOCK_EX); err != nil {
			f.Close()
			if errors.Is(err, unix.EINTR) {
				continue
			}
			return nil, err
		}
		// El dueño anterior borra el nombre antes de cerrar. Si esperamos sobre
		// ese inodo ya desvinculado, hay que competir de nuevo por el actual.
		info, err := f.Stat()
		if err != nil {
			f.Close()
			return nil, err
		}
		actual, err := os.Stat(ruta)
		if err == nil && os.SameFile(info, actual) {
			return func() error { return errors.Join(os.Remove(ruta), f.Close()) }, nil
		}
		f.Close()
		if err != nil && !os.IsNotExist(err) {
			return nil, err
		}
	}
	return nil, ctx.Err()
}
