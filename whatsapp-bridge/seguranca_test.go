package main

import "testing"

func TestSafeName(t *testing.T) {
	casos := map[string]string{
		`..\..\AppData\Startup\x.bat`: "x.bat",
		`../../etc/passwd`:            "passwd",
		`C:\Windows\win.ini`:          "win.ini",
		`relatorio: final?.pdf`:       "relatorio_ final_.pdf",
		`...oculto`:                   "oculto",
		`..`:                          "",
		``:                            "",
		`NUL.txt`:                     "_NUL.txt",
		"linha1\nlinha2.pdf":          "linha1_linha2.pdf",
	}
	for entrada, esperado := range casos {
		if got := safeName(entrada); got != esperado {
			t.Errorf("safeName(%q) = %q, esperado %q", entrada, got, esperado)
		}
	}
	if got := umaLinha.Replace("a\nCZAP_QR:x\r\nb"); got != "a CZAP_QR:x  b" {
		t.Errorf("umaLinha = %q", got)
	}
}
