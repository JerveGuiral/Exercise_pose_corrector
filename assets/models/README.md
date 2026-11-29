# Pose model

Put the MoveNet model file here, named exactly:

    movenet_lightning_int8.tflite

Download "MoveNet SinglePose Lightning, TFLite int8" from Google:
https://www.kaggle.com/models/google/movenet/tfLite/singlepose-lightning-tflite-int8

Kaggle downloads it as an archive. Unzip it, then rename the `.tflite` file inside
(about 2.9 MB, usually called `4.tflite`) to `movenet_lightning_int8.tflite`.

The app expects this exact model: 192×192 uint8 RGB input, output
1×1×17×3 (y, x, score for 17 keypoints).
