import torch

from pathlib import Path

# print(torch.__version__)
# print(torch.cuda.is_available())

text_path = Path(__file__).with_name("the_verdict.txt")

with text_path.open("r", encoding="utf-8") as f:
    raw_text = f.read()

# Display the total number of characters
print("Total number of character:", len(raw_text))

# Display the first 98 characters
print(raw_text[:99])