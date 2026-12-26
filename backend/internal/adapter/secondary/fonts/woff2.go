package fonts

import (
	"bytes"
	"encoding/binary"
	"errors"
	"fmt"
	"io"

	"github.com/andybalholm/brotli"
	"github.com/go-text/typesetting/font"
	"github.com/go-text/typesetting/font/opentype"
)

var errWOFF2 = errors.New("malformed WOFF2 font")

// knownTags are the table names WOFF2 writes as a number.
const knownTags = "cmapheadhheahmtxmaxpnameOS/2postcvt fpgmglyflocaprepCFF VORGEBDTEBLCgasphdmxkernLTSHPCLTVDMXvheavmtx" +
	"BASEGDEFGPOSGSUBEBSCJSTFMATHCBDTCBLCCOLRCPALSVG sbixacntavarbdatblocbslncvarfdscfeatfmtxfvargvarhstyjustlcarmort" +
	"morxopbdproptrakZapfSilfGlatGlocFeatSill"

const (
	woff2HeaderSize = 48
	arbitraryTag    = 63
	// maxFontSize is well above any font that is worth embedding.
	maxFontSize = 1 << 28
)

type table struct {
	tag         string
	transformed bool
	data        []byte
}

// parseWOFF2 reads what is needed to measure text: everything except the
// outlines of the glyphs.
func parseWOFF2(data []byte) (*font.Font, error) {
	tables, err := unpackWOFF2(data)
	if err != nil {
		return nil, err
	}
	kept := tables[:0]
	for _, t := range tables {
		switch {
		case t.tag == "glyf", t.tag == "loca", t.tag == "DSIG":
			continue
		case t.tag == "hmtx" && t.transformed:
			t.data = withoutBearings(t.data, tables)
		}
		kept = append(kept, t)
	}
	loader, err := opentype.NewLoader(bytes.NewReader(sfnt(kept)))
	if err != nil {
		return nil, fmt.Errorf("read font: %w", err)
	}
	f, err := font.NewFont(loader)
	if err != nil {
		return nil, fmt.Errorf("read font: %w", err)
	}
	return f, nil
}

func unpackWOFF2(data []byte) ([]table, error) {
	if len(data) < woff2HeaderSize || string(data[:4]) != "wOF2" {
		return nil, errWOFF2
	}
	count := int(binary.BigEndian.Uint16(data[12:]))
	compressed := int(binary.BigEndian.Uint32(data[20:]))
	r := reader{data: data[woff2HeaderSize:]}
	tables := make([]table, count)
	sizes := make([]int, count)
	total := 0
	for i := range tables {
		flags := r.byte()
		version := flags >> 6
		t := &tables[i]
		if known := int(flags & arbitraryTag); known != arbitraryTag {
			t.tag = knownTags[known*4 : known*4+4]
		} else {
			t.tag = string(r.take(4))
		}
		// for glyf and loca the versions count the other way around
		t.transformed = version != 0
		if t.tag == "glyf" || t.tag == "loca" {
			t.transformed = version != 3
		}
		sizes[i] = r.base128()
		if t.transformed {
			sizes[i] = r.base128()
		}
		total += sizes[i]
	}
	if r.failed || compressed > len(r.data) || total > maxFontSize {
		return nil, errWOFF2
	}
	unpacked := make([]byte, total)
	if _, err := io.ReadFull(brotli.NewReader(bytes.NewReader(r.data[:compressed])), unpacked); err != nil {
		return nil, fmt.Errorf("unpack font: %w", err)
	}
	for i := range tables {
		tables[i].data, unpacked = unpacked[:sizes[i]], unpacked[sizes[i]:]
	}
	return tables, nil
}

type reader struct {
	data   []byte
	failed bool
}

func (r *reader) take(n int) []byte {
	if len(r.data) < n {
		r.failed = true
		return make([]byte, n)
	}
	head := r.data[:n]
	r.data = r.data[n:]
	return head
}

func (r *reader) byte() byte { return r.take(1)[0] }

// base128 reads a number of up to 5 bytes with 7 bits each.
func (r *reader) base128() int {
	n := 0
	for range 5 {
		b := r.byte()
		n = n<<7 | int(b&0x7f)
		if b&0x80 == 0 {
			return n
		}
	}
	r.failed = true
	return 0
}

// withoutBearings turns a transformed hmtx table into a plain one with side
// bearings of 0, which don't matter for the width of text.
func withoutBearings(data []byte, tables []table) []byte {
	glyphs, metrics := 0, 0
	for _, t := range tables {
		switch {
		case t.tag == "maxp" && len(t.data) >= 6:
			glyphs = int(binary.BigEndian.Uint16(t.data[4:]))
		case t.tag == "hhea" && len(t.data) >= 36:
			metrics = int(binary.BigEndian.Uint16(t.data[34:]))
		}
	}
	if metrics > glyphs || len(data) < 1+2*metrics {
		return nil
	}
	out := make([]byte, 4*metrics+2*(glyphs-metrics))
	for i := range metrics {
		copy(out[4*i:], data[1+2*i:3+2*i])
	}
	return out
}

// sfnt packs tables into an uncompressed font.
func sfnt(tables []table) []byte {
	const headerSize, entrySize = 12, 16
	out := binary.BigEndian.AppendUint32(nil, 0x00010000)
	out = binary.BigEndian.AppendUint16(out, uint16(len(tables))) //nolint:gosec // read from 16 bits
	out = append(out, make([]byte, 6)...)                         // for binary search, which nobody uses
	at := headerSize + entrySize*len(tables)
	for _, t := range tables {
		out = append(out, t.tag...)
		out = binary.BigEndian.AppendUint32(out, 0)                   // checksum
		out = binary.BigEndian.AppendUint32(out, uint32(at))          //nolint:gosec // below maxFontSize
		out = binary.BigEndian.AppendUint32(out, uint32(len(t.data))) //nolint:gosec // as above
		at += (len(t.data) + 3) &^ 3
	}
	for _, t := range tables {
		out = append(out, t.data...)
		for len(out)%4 != 0 {
			out = append(out, 0)
		}
	}
	return out
}
