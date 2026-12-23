"""Train a small masked-letter network on the benchmark's training words only."""
from pathlib import Path
import json
import subprocess
import torch
from torch import nn

ROOT = Path(__file__).resolve().parent
device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
torch.manual_seed(42)
torch.set_num_threads(4)
source = "console.log(JSON.stringify(require('./benchmark').split(require('./docs/words')).train))"
words = json.loads(subprocess.check_output(["node", "-e", source], cwd=ROOT))
# Context slots are in reading order. 26 = unknown, 27 = out of bounds.
padded, positions = [], []
for row, word in enumerate(words):
    padded.append([27]*4 + [ord(c)-97 for c in word] + [27]*(16-len(word)))
    positions.extend((row, k+4) for k in range(len(word)))
data = torch.tensor(padded, device=device)
pairs = torch.tensor(positions, device=device)
neighbors = torch.tensor([-4,-3,-2,-1,1,2,3,4], device=device)
letters = torch.arange(26,device=device)
dictionary = (data[:,:,None] == letters).any(1)
net = nn.Sequential(nn.Linear(8*28+26,128), nn.ReLU(), nn.Dropout(0.18),
                    nn.Linear(128,96), nn.ReLU(), nn.Linear(96,26)).to(device)
loss_fn = nn.CrossEntropyLoss()
steps, batch = 4400, 1024
optim = torch.optim.AdamW(net.parameters(), lr=0.003)
schedule = torch.optim.lr_scheduler.CosineAnnealingLR(optim, steps, eta_min=0.00025)
index = torch.arange(batch,device=device)
print(f"{device}, {len(words)} training words, {len(positions)} positions",flush=True)

for step in range(steps):
    ids, center = pairs[torch.randint(len(pairs),(batch,),device=device)].T
    target = data[ids,center]
    around = data[ids[:,None],center[:,None]+neighbors]
    # Hide every occurrence of each unguessed letter, including the target.
    revealed = torch.rand(batch,28,device=device) < torch.rand(batch,1,device=device)
    revealed[index,target] = False
    revealed[:,27] = True
    visible = torch.where(revealed[index[:,None],around],around,26)
    known = dictionary[ids]
    misses = torch.rand(batch,26,device=device) < (torch.rand(batch,1,device=device)*0.28)
    used = (revealed[:,:26] & known) | (misses & ~known)
    encoding = torch.zeros(batch,8,28,device=device)
    encoding.scatter_(2,visible[:,:,None],1)
    x = torch.cat([encoding.flatten(1),used.float()],1)
    logits = net(x).masked_fill(used,-1e6)
    loss = loss_fn(logits,target)
    optim.zero_grad(set_to_none=True)
    loss.backward()
    optim.step()
    schedule.step()
    if (step+1)%1000 == 0 or step==steps-1:
        print(step+1, "training cross-entropy", round(loss.item(),4),flush=True)

# Export simple row-major layers. JS uses the same masks and softmax.
layers = []
for layer in net:
    if isinstance(layer,nn.Linear):
        layers.append({"bias":[round(v,6) for v in layer.bias.tolist()],
                       "weights":[round(v,6) for v in layer.weight.flatten().tolist()]})
model = {'vocabSize':len(words), 'seed':42, 'layers':layers}
(ROOT/'docs'/'network.js').write_text("const NETWORK = "+json.dumps(model,separators=(',',':'))+
    ";\nif (typeof module !== 'undefined') module.exports = NETWORK;\n",encoding="utf-8")
