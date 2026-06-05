import {
	formatSubtitleText,
	getActiveSubtitleCue,
	getSubtitleFontSize,
} from "./SubtitleTelop";
import type {CaptionCue} from "../types/captions";

function assert(condition: boolean, message: string) {
	if (!condition) {
		throw new Error(message);
	}
}

function assertEqual<T>(actual: T, expected: T, message: string) {
	if (actual !== expected) {
		throw new Error(`${message}: expected ${expected}, received ${actual}`);
	}
}

const cues: CaptionCue[] = [
	{text: "最初の字幕", startSec: 0, endSec: 1},
	{text: "現在表示される字幕", startSec: 1, endSec: 2},
	{text: "後続の字幕", startSec: 2, endSec: 3},
];

assertEqual(
	getActiveSubtitleCue(cues, 45, 0, 30)?.text,
	"現在表示される字幕",
	"current frame should select only the active cue",
);

assertEqual(
	getActiveSubtitleCue(cues, 90, 0, 30),
	null,
	"end frame should be exclusive",
);

assertEqual(
	formatSubtitleText("これはとても長い日本語字幕テキストです"),
	"これはとても長い日本語字幕テ\nキストです",
	"long Japanese subtitles should be balanced into two lines",
);

assertEqual(
	formatSubtitleText(
		"これはかなり長い字幕テキストで二行を超えそうな場合でも安全に収めますそして最後は省略します",
	),
	"これはかなり長い字幕テキストで二行を\n超えそうな場合でも安全に収めますそ…",
	"very long subtitles should be clamped to two lines",
);

assert(getSubtitleFontSize("短い字幕") > getSubtitleFontSize("これはとても長い日本語字幕テキストです"), "font size should shrink as text grows");
