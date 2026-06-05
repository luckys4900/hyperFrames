import {getTitleTypography} from "./TitleCard";

function assertEqual<T>(actual: T, expected: T, message: string) {
	if (actual !== expected) {
		throw new Error(`${message}: expected ${expected}, received ${actual}`);
	}
}

assertEqual(
	getTitleTypography("短いタイトル").fontSize,
	"4rem",
	"12 characters or fewer should use the largest title size",
);

assertEqual(
	getTitleTypography("これは標準サイズのタイトルです").fontSize,
	"3.45rem",
	"13 to 22 characters should use the standard title size",
);

assertEqual(
	getTitleTypography("これは少し長いタイトルなので小さめに表示します").fontSize,
	"2.95rem",
	"23 to 34 characters should use the smaller title size",
);

assertEqual(
	getTitleTypography(
		"これはかなり長いタイトルなので三行程度に収まるようさらに小さく表示します",
	).fontSize,
	"2.45rem",
	"35 characters or more should use the smallest title size",
);

assertEqual(
	getTitleTypography("ABCDEFGHIJKLMNOPQRSTUVWXYZ123456789").letterSpacing,
	"0",
	"letter spacing should be explicitly controlled",
);
