# ParkFlow - Sistema de Estacionamento Didático 🚗🏍️

Este projeto é um sistema didático de gestão de estacionamento, desenvolvido de forma simples e direta para fins de aprendizado de arquitetura web, integrações de APIs com Flask (Python), persistência em banco de dados relacional (MySQL) e containerização (Docker e Docker Compose).

---

## Tecnologias Utilizadas

- **Frontend**: HTML5 semântico, CSS3 (com design escuro moderno, glassmorphism e responsividade) e JavaScript Vanilla (para requisições assíncronas via `fetch`).
- **Backend**: Python 3.11 com Flask.
- **Banco de Dados**: MySQL 8.0 (utilizando conexões SQL diretas com o driver `PyMySQL` para facilitar o entendimento de queries).
- **Ambiente**: Docker & Docker Compose.

---

## 📂 Estrutura de Arquivos

```text
parking_system/
├── app/
│   ├── static/
│   │   ├── css/
│   │   │   └── style.css      # Estilos visuais e transições
│   │   └── js/
│   │       └── main.js        # Chamadas de API e manipulação do DOM
│   ├── templates/
│   │   └── index.html         # Página única (Dashboard)
│   ├── main.py                # Servidor Flask e lógica de APIs
│   └── requirements.txt       # Dependências do Python
├── db/
│   └── schema.sql             # Estrutura do banco de dados (MySQL)
├── Dockerfile                 # Configuração da imagem do Flask
├── docker-compose.yml         # Orquestração dos containers (Flask + MySQL)
└── README.md                  # Este guia explicativo
```

---

## 🚀 Como Executar o Projeto com Docker

Para rodar este projeto, você precisa ter o **Docker** e o **Docker Compose** instalados na sua máquina.

1. **Abra a pasta do projeto no VS Code**:
   Recomendamos abrir a pasta `parking_system` no seu editor.

2. **Inicie os Containers**:
   Abra o terminal (PowerShell ou terminal integrado do VS Code) e execute o comando:
   ```bash
   docker-compose up --build
   ```
   *Nota: Esse comando irá baixar as imagens do MySQL e do Python, criar as redes internas, compilar o Dockerfile da aplicação web e inicializar o banco de dados carregando o script `schema.sql`.*

3. **Acesse no Navegador**:
   Abra o seu navegador e acesse:
   [http://localhost:5000](http://localhost:5000)

4. **Desligar o sistema**:
   Para parar a execução, aperte `Ctrl + C` no terminal ou digite:
   ```bash
   docker-compose down
   ```

---

## 💻 Conectando no MySQL Workbench

Como o banco de dados está rodando em um container, a porta **3306** foi exposta para o seu computador (`localhost`). Você pode conectá-la diretamente no MySQL Workbench usando as seguintes credenciais:

- **Host (Hostname)**: `localhost`
- **Port (Porta)**: `3306`
- **Username (Usuário)**: `parking_user` *(ou `root` para acesso total)*
- **Password (Senha)**: `parking_password` *(se conectar como root, use: `rootpassword`)*
- **Default Schema (Banco)**: `parking_db`

Ao conectar, você verá a tabela `tickets` criada e poderá rodar queries diretamente nela para acompanhar as operações realizadas na página web em tempo real!

---

## 🎯 Regras de Cobrança e Funcionamento

Para fins didáticos, a lógica de cálculo de preço funciona da seguinte forma:
1. **Período de Tolerância**: Os primeiros **15 minutos** de estacionamento são gratuitos (R$ 0,00).
2. **Taxa por Tipo de Veículo**:
   - **Carro**: R$ 10,00 por hora.
   - **Moto**: R$ 5,00 por hora.
3. **Arredondamento**: Após ultrapassada a tolerância, o sistema calcula a diferença de tempo e arredonda para cima as horas adicionais (cobrança de fração como hora cheia). Exemplo:
   - Carro ficou 10 minutos -> Grátis.
   - Carro ficou 1 hora e 2 minutos -> Cobrado 2 horas = R$ 20,00.
