export interface TravelRequest {
  destination: string;
  days: number;
  budget: number;
  currency?: string;
  preferences?: string;
}

export const generateTravelPlan = async (data: TravelRequest) => {
  try {
    const response = await fetch("http://localhost:8000/plan", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...data,
        currency: data.currency || "TND",
      }),
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.statusText}`);
    }

    const result = await response.json();
    return result.plan;
  } catch (error) {
    console.error("Failed to generate plan:", error);
    throw error;
  }
};
