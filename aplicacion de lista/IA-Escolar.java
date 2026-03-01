IA-Escolar
 ├── server.js
 ├── package.json
 └── public
      ├── index.html
      ├── style.css
      └── script.js
      npm init -y
npm install express cors dotenv openai
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI from "openai";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

app.post("/preguntar", async (req, res) => {
  const { pregunta } = req.body;

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "Eres un tutor experto en todas las materias de secundaria." },
        { role: "user", content: pregunta }
      ],
    });

    res.json({ respuesta: completion.choices[0].message.content });
  } catch (error) {
    res.status(500).json({ error: "Error al generar respuesta" });
  }
});

app.listen(3000, () => {
  console.log("Servidor corriendo en http://localhost:3000");
});
<!DOCTYPE html>
<html>
<head>
  <title>IA Escolar</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>

<h1>IA para Tareas 📚</h1>

<textarea id="pregunta" placeholder="Escribe tu pregunta aquí..."></textarea>
<br>
<button onclick="enviarPregunta()">Preguntar</button>

<h2>Respuesta:</h2>
<div id="respuesta"></div>

<script src="script.js"></script>

</body>
</html>
body {
  font-family: Arial;
  text-align: center;
  background-color: #f4f4f4;
}

textarea {
  width: 60%;
  height: 100px;
}

button {
  padding: 10px 20px;
  margin: 10px;
}
async function enviarPregunta() {
  const pregunta = document.getElementById("pregunta").value;

  const response = await fetch("/preguntar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pregunta })
  });

  const data = await response.json();
  document.getElementById("respuesta").innerText = data.respuesta;
}
