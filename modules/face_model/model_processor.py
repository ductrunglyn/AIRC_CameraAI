from modules.face_model.face_rec_model import get_id, load_models

class ModelProcessor:
    def __init__(self, model=None):
        # self.models = load_models()
        self.current_model = model if model else "default"

    def switch_model(self, new_model):
        if new_model in self.models:
            self.current_model = new_model
            return f"✅ Switched to model: {new_model}"
        return f"❌ Model {new_model} not found."

    def process(self, frame):
        """Apply model to frame and return detected IDs."""
        # return get_id(frame, self.models[self.current_model])
        return ["PER_1", "PER_2"]
