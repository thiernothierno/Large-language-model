import torch
import re
import tiktoken
from torch.utils.data import Dataset, DataLoader

from pathlib import Path

# print(torch.__version__)
# print(torch.cuda.is_available())

text_path = Path(__file__).with_name("document.txt")

with text_path.open("r", encoding="utf-8") as f:
    raw_text = f.read()

# print(len(raw_text))

# Text tokenization
tokenizer = tiktoken.get_encoding("gpt2")

# tokens = tokenizer.encode(raw_text)

# print(tokens[:15])

# print(tokenizer.decode(tokens[:15]))


# Implement a data loader using PyTorch's built in DataLoader and Dataset classes.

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
                         stride=4, shuffle=True, drop_last=True,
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
# print("first batch: ",first_batch)
# print("second batch: ",second_batch)


# Now let's convert the document_txt into embedding layer

vocab_size = tokenizer.n_vocab
output_dim = 256
token_embedding_layer = torch.nn.Embedding(vocab_size, output_dim)
max_length = 4
dataloader = create_dataloader_v1(
    raw_text, batch_size=8, max_length=max_length,
    stride=max_length, shuffle=False
)

data_iter = iter(dataloader)
inputs, targets = next(data_iter)
# print("Token IDs: \n", inputs)
# print("\nInputs shape:\n", inputs.shape)
# print("Token IDs: \n", targets)
# print("\nInputs shape:\n", targets.shape)


# Embedding tokens into 256-dimensional vectors
token_embeddingss = token_embedding_layer(inputs)
# print(token_embeddingss.shape)



# For a GPT model's absolute embedding approach, we just need to create another embedding layer that has the same embedding dimension as the token_embedding_layer.

context_length = max_length
pos_embedding_layer = torch.nn.Embedding(context_length, output_dim)
pos_embeddings = pos_embedding_layer(torch.arange(context_length))
# print(pos_embeddings.shape)

# Add the four 256-dimensional vecors directly to the token embeddings.
# PyTorch will add the 4 x 256-dimensional pos_embeddings tensor to each 4 x 256-dimensional token embedding tensor in each of the eight batches.

input_embeddings = token_embeddingss + pos_embeddings
print(input_embeddings.shape) 

# These inputs can now be processed by the main LLM modules.  