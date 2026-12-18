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

context_size = 10
x = enc_sample[:context_size]
y = enc_sample[1:context_size + 1]
# print(f"x: {x}")
# print(f"y:     {y}")


# Let's create the next word prediction
for i in range(1, context_size+1):
    context = enc_sample[:i]
    desired = enc_sample[i]
    # print(context,  "------>",  desired)

for i in range(1, context_size+1):
    context = enc_sample[:i]
    desired = enc_sample[i]
    # print(tokenizer_bpe.decode(context),  "------>",  tokenizer_bpe.decode([desired]))


# Next Implement an efficient data loader that iterates over the input dataset and return the inputs and targets as PyTorch tensors.
# We are interested in returning two tensors: an input tensor containing the text that the LLM sees and a target tensor for the LLM to predict.
# For the efficient data loader implementation, we will use PyTorch's built-in Dataset and DataLoader classes.

import torch
from torch.utils.data import Dataset, DataLoader

class GPTDatasetV1(Dataset):
    def __init__(self, txt, tokenizer, max_length, stride):
        self.input_ids = []
        self.target_ids = []
        # Tokenize the entire text
        token_ids = tokenizer.encode(txt)
        # Use the sliding window to chunk the book into overlapping sequence of max_length
        for i in range(0, len(token_ids) - max_length, stride):
            input_chunk = token_ids[i:i + max_length]
            target_chunk = token_ids[i+1: i + max_length +1]
            self.input_ids.append(torch.tensor(input_chunk))
            self.target_ids.append(torch.tensor(target_chunk))

    # Return the total number of rows in the dataset
    def __len__(self):
        return len(self.input_ids)


    # Return a single row from the dataset
    def __getitem__(self, index):
        return self.input_ids[index], self.target_ids[index]


# Data loader to generate batches with input-with pairs
def create_dataloader_v1(txt, batch_size=4, max_length=256,
                         stride=128, shuffle=True, drop_last=True,
                         num_workers=0):
    # Initialize the tokenizer
    tokenizer = tiktoken.get_encoding("gpt2")
    # Create dataset
    dataset = GPTDatasetV1(txt, tokenizer, max_length, stride)
    dataloader = DataLoader(
        dataset,
        batch_size=batch_size,
        shuffle=shuffle,
        drop_last=drop_last, # drop the last batch if it is shorter than the specified batch_size to prevent loss spikes during training
        num_workers=num_workers # The number of CPU processes to use for preprocessing

    )
    return dataloader


# Let's test the dataloader with a batch size of 1 for an LLM with context size of 4 for intuition

dataloader = create_dataloader_v1(raw_text, batch_size=8, max_length=4, stride=4, shuffle=False)
data_iter = iter(dataloader)
first_batch = next(data_iter)
second_batch = next(data_iter)
third_batch = next(data_iter)
forth_batch = next(data_iter)
# print("first batch: ",first_batch)
# print("second batch: ",second_batch)
# print("third batch: ", third_batch)
# print("forth batch: ", forth_batch)


# Last step in preparing the input text for LLM training is to create token embeddings (convert the token IDs into embedding vectors)
# preparation involves tokenizing the text, conveting text tokens into token IDs, and converting token IDs into embedding vectors.

# For the sake of simplicity let's use a small example to visualize how to token ids are converted into embedding vectors

input_ids = torch.tensor([2,3,5,1])
vocab_size = 6 # number of vocabulary (6 words)
output_dim1 = 3 # want to create an embedding of size 3

torch.manual_seed(123) # Instantiate an embedding layer for reproducibility 
embedding_layer = torch.nn.Embedding(vocab_size, output_dim1)
# print(embedding_layer.weight)

# print(embedding_layer(torch.tensor([2])))

# We've seen how to convert a single token ID into a three-dimensional embedding vector. Let's now apply that to all four input
# IDs (torch.tensor([2,3,5,1]))

# print(embedding_layer(input_ids))
# Note: Each row of the output is obtained via a lookup operation from the embedding weight matrix.
# Embedding layers perform a lookup operation, retrieving the embedding vector corresponding to the token ID from the embedding layer's weight matrix.

# Now let's convert the the_verdict_txt into embedding layer
vocab_size_raw_text = tokenizer_bpe.n_vocab
output_dim_raw_text = 256
token_embedding_layer = torch.nn.Embedding(vocab_size_raw_text, output_dim_raw_text)
max_length = 4
dataloader_raw_text = create_dataloader_v1(
    raw_text, batch_size=8, max_length=max_length,
    stride=max_length, shuffle=False
)

data_iter_raw_text = iter(dataloader_raw_text)
inputs, targets = next(data_iter_raw_text)
# print("Token IDs: \n", inputs)
# print("\nInputs shape:\n", inputs.shape)

# Embedding tokens into 256-dimensional vectors
token_embeddingss = token_embedding_layer(inputs)
# print(token_embeddingss.shape)
# Next, we'll add a small modification to these embedding vectors to encode positional information about a token withing a text

# For a GPT model's absolute embedding approach, we just need to create another embedding layer that has the same embedding dimension as the token_embedding_layer.

context_length = max_length
pos_embedding_layer = torch.nn.Embedding(context_length, output_dim_raw_text)
pos_embeddings = pos_embedding_layer(torch.arange(context_length))
print(pos_embeddings.shape)

# Add the four 256-dimensional vecors directly to the token embeddings.
# PyTorch will add the 4 x 256-dimensional pos_embeddings tensor to each 4 x 256-dimensional token embedding tensor in each of the eight batches.

input_embeddings = token_embeddingss + pos_embeddings
print(input_embeddings.shape) 
