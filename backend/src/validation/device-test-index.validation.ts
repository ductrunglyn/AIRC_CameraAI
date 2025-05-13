import { object, string, TypeOf, date, boolean, number, array } from "zod";

export const CreateDeviceTestIndexSchema = object({
    device_test_index: string({
        required_error: "Device test index is required",
    }),
    device_unit: string({ required_error: "Device unit is required" }),
    convert_to: number({ required_error: "Convert to is required" }),
    test_index_code: string({ required_error: "Test index code is required" }),
});

export const CreateDeviceTestIndexWithCodeSchema =
    CreateDeviceTestIndexSchema.extend({
        device_code: string({ required_error: "Device code is required" }),
    });

export const CreateListDeviceTestIndexSchema = array(
    CreateDeviceTestIndexSchema
);
