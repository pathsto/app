package armar

import "golang.org/x/sys/unix"

func intercambiar(origen, destino string) error {
	return unix.Renameat2(unix.AT_FDCWD, origen, unix.AT_FDCWD, destino, unix.RENAME_EXCHANGE)
}
