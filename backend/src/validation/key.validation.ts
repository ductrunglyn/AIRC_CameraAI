import { object, string, TypeOf, date, boolean, number } from "zod";

export const CreateKeySchema = object({
    quantity: number({ required_error: "Quantity is required" }),
});
