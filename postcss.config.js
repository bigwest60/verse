import autoprefixer from "autoprefixer";
import cssnano from "cssnano";

export default {
	plugins: [
		autoprefixer({
			grid: true,
			flexbox: true,
		}),
		cssnano({
			options: {
				discardComments: {
					removeAll: true,
				},
			},
		}),
	],
};
