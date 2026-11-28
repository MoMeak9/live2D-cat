// Windows x64 activity sampler. Only press/release flags leave the message loop.
package main

import (
	"encoding/binary"
	"io"
	"os"
	"runtime"
	"syscall"
	"unsafe"
)

var user32 = syscall.NewLazyDLL("user32.dll")
var readInput = user32.NewProc("GetRawInputData")
var systemMetric = user32.NewProc("GetSystemMetrics")

type device struct {
	page, usage uint16
	flags       uint32
	window      uintptr
}

type message struct {
	window         uintptr
	id             uint32
	wparam, lparam uintptr
	time           uint32
	x, y           int32
	private        uint32
}

type header struct {
	kind, size     uint32
	device, wparam uintptr
}

func sendPulse(pulse byte) {
	if _, err := os.Stdout.Write([]byte{pulse}); err != nil {
		os.Exit(0)
	}
}

func handleInput(handle uintptr) {
	var packet struct {
		header
		data [24]byte // accommodates RAWKEYBOARD and RAWMOUSE
	}
	size := uint32(unsafe.Sizeof(packet))
	n, _, _ := readInput.Call(handle, 0x10000003, uintptr(unsafe.Pointer(&packet)),
		uintptr(unsafe.Pointer(&size)), unsafe.Sizeof(packet.header))
	if n == 0xffffffff {
		return
	}
	switch packet.kind {
	case 1: // RAWKEYBOARD.Flags; keys and scan codes are never decoded.
		if binary.LittleEndian.Uint16(packet.data[2:4])&1 == 0 {
			sendPulse('K')
		}
	case 0: // RAWMOUSE.usButtonFlags
		flags := binary.LittleEndian.Uint16(packet.data[4:6])
		if flags&0xf == 0 {
			return
		}
		swapped, _, _ := systemMetric.Call(23) // SM_SWAPBUTTON
		down, up := uint16(1), uint16(2)
		if swapped != 0 {
			down, up = 4, 8
		}
		if flags&down != 0 {
			sendPulse('D')
		}
		if flags&up != 0 {
			sendPulse('U')
		}
	}
}

func main() {
	runtime.LockOSThread()
	go func() { _, _ = io.Copy(io.Discard, os.Stdin); os.Exit(0) }()
	class, _ := syscall.UTF16PtrFromString("STATIC")
	window, _, _ := user32.NewProc("CreateWindowExW").Call(0, uintptr(unsafe.Pointer(class)),
		0, 0, 0, 0, 0, 0, ^uintptr(2), 0, 0, 0) // HWND_MESSAGE
	if window == 0 {
		os.Exit(1)
	}
	const inputSink = 0x100
	devices := [...]device{{1, 6, inputSink, window}, {1, 2, inputSink, window}}
	ok, _, _ := user32.NewProc("RegisterRawInputDevices").Call(uintptr(unsafe.Pointer(&devices[0])),
		uintptr(len(devices)), unsafe.Sizeof(devices[0]))
	if ok == 0 {
		os.Exit(1)
	}
	get := user32.NewProc("GetMessageW")
	dispatch := user32.NewProc("DispatchMessageW")
	var msg message
	for {
		result, _, _ := get.Call(uintptr(unsafe.Pointer(&msg)), 0, 0, 0)
		if int32(result) <= 0 {
			return
		}
		if msg.id == 0xff {
			handleInput(msg.lparam)
		} // WM_INPUT
		dispatch.Call(uintptr(unsafe.Pointer(&msg)))
	}
}
