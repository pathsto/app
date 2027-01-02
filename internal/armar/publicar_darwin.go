package armar

import "golang.org/x/sys/unix"

func intercambiar(origen, destino string) error {
	return unix.RenamexNp(origen, destino, unix.RENAME_SWAP)
}
