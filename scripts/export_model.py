"""Re-export the upstream trained state dict. No network or model code from the checkpoint."""
from pathlib import Path
import hashlib
import torch
import torchvision
import onnx

source = Path('.cache/food.bin')
target = Path('demo/assets/food101.onnx')
if hashlib.sha256(source.read_bytes()).hexdigest() != '42cd5d9988f0830588b3be5107197c9b622c9b73426377975c07e8b24e346680':
    raise ValueError('Unexpected source checkpoint')
torch.set_num_threads(2)
ref = torch.load(source, map_location='cpu', weights_only=True)
state = {k.removeprefix('module.'): v for k, v in ref['state_dict'].items()}
model = torchvision.models.mobilenet_v2(weights=None, num_classes=101)
model.load_state_dict(state, strict=True)
model.eval()
with torch.inference_mode():
    torch.onnx.export(model, torch.zeros(1,3,224,224), target, opset_version=17,
                      input_names=['image'], output_names=['logits'], dynamo=False)
onnx.checker.check_model(str(target))
print('ONNX SHA-256:', hashlib.sha256(target.read_bytes()).hexdigest())
