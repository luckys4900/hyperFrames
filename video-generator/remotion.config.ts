/**
 * Note: When using the Node.JS APIs, the config file
 * doesn't apply. Instead, pass options directly to the APIs.
 *
 * All configuration options: https://remotion.dev/docs/config
 */

import { config as loadDotenv } from "dotenv";

import { Config } from "@remotion/cli/config";
import { enableTailwind } from "@remotion/tailwind-v4";

loadDotenv();

Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.overrideWebpackConfig((webpackConfig) => {
	const config = enableTailwind(webpackConfig);
	config.resolve = config.resolve || {};
	config.resolve.fallback = {
		...config.resolve.fallback,
		fs: false,
		path: false,
	};
	return config;
});
