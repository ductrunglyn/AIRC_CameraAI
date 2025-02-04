# Parse the model output
import re
from typing import Dict, List, Tuple

from database.dbo.face_dbo import FaceDBO
from database.dbo.person_dbo import PersonDBO


def parse_model_output(model_output: str) -> Tuple[List, List]:
    # Use regex to find content within square brackets
    sections = re.findall(r'\[.*?\]', model_output)

    # Parse face section
    face_descriptions = eval(sections[0])  # Convert the string to a list
    face_bboxes = eval(sections[1])  # Convert string representation of bounding boxes to a list
    faces = []
    for i, desc in enumerate(face_descriptions):
        # print("desc:", desc)
        # face_label, emotion = desc.split(" - ")
        face_label = desc
        face_label = face_label.split(": ")[-1]
        # emotion_id = {"Angry": 0, "Disgust": 1, "Fear": 2, "Happy": 3, "Neutral": 4, "Sad": 5, "Surprise": 6}.get(emotion, -1)  # Map emotions to IDs
        bbox = face_bboxes[i]
        # faces.append(FaceDBO(face=face_label, bounding_box=bbox, emotion_id=emotion_id))
        faces.append(FaceDBO(face=face_label, bounding_box=bbox, emotion_id=-1))

    # Parse person section
    person_descriptions = eval(sections[2])  # Convert the string to a list
    person_bboxes = eval(sections[3])  # Convert string representation of bounding boxes to a list
    persons = []
    for i, desc in enumerate(person_descriptions):
        # print("desc:", desc)
        action_label = desc.split(": ")[-1]
        # action_id = {"NoAction": 0, "Action": 1}.get(action_label, -1)  # Map actions to IDs
        bbox = person_bboxes[i]
        persons.append(PersonDBO(keypoints=[], action=action_label, bounding_box=bbox))  # Replace keypoints as needed

    return persons, faces
