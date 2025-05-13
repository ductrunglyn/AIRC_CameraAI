import { object, string, TypeOf, date, boolean, number, array } from "zod";

export const CreateTestResultSchema = object({
    check: boolean().optional(),
    barcode: string({ required_error: "Barcode ID is required" }),
    device_code: string({ required_error: "Device code is required" }),
    data: array(
        object({
            lis_lab_indicator_id: string({
                required_error: "LIS lab indicator ID is required",
            }),
            lab_indicator_value: string({
                required_error: "Lab indicator value is required",
            }),
        })
    ),
});
