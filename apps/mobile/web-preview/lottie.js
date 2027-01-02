// Browser stand-in for lottie-react-native. Shows a still frame, so screenshots are repeatable.
const React = require("react");
const { View } = require("react-native");
const lottie = require("lottie-web/build/player/lottie_light");

const LottieView = React.forwardRef(function LottieView({ source, style }, ref) {
  const host = React.useRef(null);
  React.useImperativeHandle(ref, () => ({ play() {}, reset() {}, pause() {}, resume() {} }));
  React.useEffect(() => {
    if (!host.current || !source) return undefined;
    const animation = lottie.loadAnimation({
      container: host.current,
      // lottie-web mutates the data it is given.
      animationData: JSON.parse(JSON.stringify(source)),
      renderer: "svg",
      autoplay: false,
      loop: false,
    });
    animation.goToAndStop(0, true);
    return () => animation.destroy();
  }, [source]);
  return React.createElement(View, { ref: host, style });
});

module.exports = LottieView;
module.exports.default = LottieView;
module.exports.__esModule = true;
