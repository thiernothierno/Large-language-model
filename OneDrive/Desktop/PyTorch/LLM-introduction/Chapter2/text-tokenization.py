import torch

from pathlib import Path

# print(torch.__version__)
# print(torch.cuda.is_available())

text_path = Path(__file__).with_name("the_verdict.txt")

with text_path.open("r", encoding="utf-8") as f:
    raw_text = f.read()

# Display the total number of characters
# print("Total number of character:", len(raw_text))

# Display the first 98 characters
# print(raw_text[:99])

# Splitting the text on whitespace character ( An example to visualize the split)
import re
text = "Hello, world. Is this-- a test?"
result_1 = re.split(r'(\s)', text)
# print(result_1)

# Splitting the text on whitespace (\s), commas, periods and other punctuation ([,.:;   ])
result_2 = re.split(r'([,.:;?_!"() \ ]|--| \s)', text)
# print(result_2)

# Remove whitespaces characters
result_3 = [item for item in result_2 if item.strip()]
# print(len(result_3))

# Now let the tokenizer to our the_verdict.txt

preprocessed = re.split(r'([,.:;?_!"()\']|--|\s)', raw_text)
preprocessed = [item for item in preprocessed if item.strip()]
# print(len(preprocessed))
# print(preprocessed[:30])

# Let's convert these tokens into a token IDs
# To do so, we need to create a vocabulary dictionary that will map each unique word to a unique integer
all_words = sorted(set(preprocessed))
# adding tokens markers signaling the start and end of a particular segment
all_words.extend(["<|endoftext|>", "<|unk|>"])
vocab_size = len(all_words)
# print(vocab_size)

# Display first 50 entries
vocab = {token:integer for integer, token in enumerate(all_words)}
for i, item in enumerate(vocab.items()):
    # print(item)
    if i >= 50:
        break

# Implementing a simple text tokenizer

class SimpleTokenizerV1:
    def __init__(self, vocab):
        self.str_to_int = vocab
        self.int_to_str = {i:s for s, i in vocab.items()}

    def encode(self, text):
        preprocessed = re.split(r'([,.:;?_!"()\']|--|\s)', text)
        preprocessed = [item for item in preprocessed if item.strip()]
        preprocessed = [item if item in self.str_to_int
                        else "<|unk|>" for item in preprocessed]
        ids = [self.str_to_int[s] for s in preprocessed]
        return ids

    def decode(self, ids):
        text = " ".join([self.int_to_str[i] for i in ids])
        text = re.sub(r'\s+([,l?!"()\'])', r'\1', text)
        return text


# Intantiate a new tokenizer

text1 = "Hello, do you like tea?"
text2 = "In the sunlit terraces of the palace"
text3 = " <|endoftext|> ".join((text1, text2))
# print(text3)
tokenizer = SimpleTokenizerV1(vocab)
# print(tokenizer.encode(text3))
# print(tokenizer.decode(tokenizer.encode(text3)))


# Most efficient tokenization technique : Byte pair encoding (BPE)
import  tiktoken
# print("tiktoken version: ", tiktoken.__version__)

tokenizer_bpe = tiktoken.get_encoding("gpt2")
text_bpe = (
    "Hello, do you like tea? <| endoftext |> In the sunlit terraces of someunknownPlace"
)

integers_bpe = tokenizer_bpe.encode(text_bpe, allowed_special={"<|endoftext|>"})
# print(integers_bpe)

strings_bpe = tokenizer_bpe.decode(integers_bpe)
# print(strings_bpe)

text_exercise = "Akwirw ier"

tokens = tokenizer_bpe.encode(text_exercise, allowed_special={"<|endoftext|>"})
# print(tokens)

token_pieces = [
    (token_id, tokenizer_bpe.decode([token_id]))
    for token_id in tokens
]
# print(token_pieces)

strings_exercise = tokenizer_bpe.decode(tokens)
# print(strings_exercise)


# Let tokenize the the_verdict.txt text using BPE

enc_text = tokenizer_bpe.encode(raw_text)
# print(len(enc_text))

# Get the first 50 tokens for demonstration purpose
enc_sample = enc_text[:50]
dec_sample = tokenizer_bpe.decode(enc_sample)
# print(dec_sample)

context_size = 4
x = enc_sample[:context_size]
y = enc_sample[1:context_size + 1]
# print(f"x: {x}")
# print(f"y:     {y}")


# Let's create the next word prediction
# for i in range(1, context_size+1):
#     context = enc_sample[:i]
#     desired = enc_sample[i]
#     print(context,  "------>",  desired)

for i in range(1, context_size+1):
    context = enc_sample[:i]
    desired = enc_sample[i]
    print(tokenizer_bpe.decode(context),  "------>",  tokenizer_bpe.decode([desired]))




