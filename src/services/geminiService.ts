
export const extractInventoryData = async (base64Image: string) => {
  try {
    const response = await fetch("/api/extract-inventory", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ base64Image }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || "Failed to extract data");
    }

    return await response.json();
  } catch (error) {
    console.error("Extraction Error:", error);
    throw error;
  }
};
