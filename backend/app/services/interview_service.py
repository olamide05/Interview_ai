import uuid
from datetime import datetime

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Company, Interview, InterviewStatus
from app.schemas import CompanyCreate, InterviewCreate, InterviewUpdate


COMPANY_SEED = [
    {
        "name": "Amazon",
        "slug": "amazon",
        "logo_url": "https://upload.wikimedia.org/wikipedia/commons/a/a9/Amazon_logo.svg",
        "description": "Cloud, commerce, logistics, and consumer technology company",
        "tech_stack": ["Java", "Python", "AWS", "DynamoDB"],
        "interview_style": "leadership_principles",
    },
    {
        "name": "OpenAI",
        "slug": "openai",
        "logo_url": "https://upload.wikimedia.org/wikipedia/commons/4/4d/OpenAI_Logo.svg",
        "description": "AI research and deployment company",
        "tech_stack": ["Python", "PyTorch", "Kubernetes", "Rust"],
        "interview_style": "system_design",
    },
    {
        "name": "Google",
        "slug": "google",
        "logo_url": "https://upload.wikimedia.org/wikipedia/commons/2/2f/Google_2015_logo.svg",
        "description": "Technology company specializing in search and cloud",
        "tech_stack": ["Go", "Java", "C++", "Python"],
        "interview_style": "algorithmic",
    },
    {
        "name": "Meta",
        "slug": "meta",
        "logo_url": "https://upload.wikimedia.org/wikipedia/commons/7/7b/Meta_Platforms_Inc._logo.svg",
        "description": "Social technology company",
        "tech_stack": ["React", "Python", "Hack", "C++"],
        "interview_style": "product_sense",
    },
    {
        "name": "Stripe",
        "slug": "stripe",
        "logo_url": "https://upload.wikimedia.org/wikipedia/commons/b/ba/Stripe_Logo%2C_revised_2016.svg",
        "description": "Financial infrastructure for the internet",
        "tech_stack": ["Ruby", "Go", "TypeScript", "Java"],
        "interview_style": "practical_coding",
    },
    {
        "name": "Netflix",
        "slug": "netflix",
        "logo_url": "https://upload.wikimedia.org/wikipedia/commons/0/08/Netflix_2015_logo.svg",
        "description": "Streaming entertainment service",
        "tech_stack": ["Java", "Python", "Node.js", "React"],
        "interview_style": "culture_fit",
    },
    {
        "name": "Microsoft",
        "slug": "microsoft",
        "logo_url": "https://upload.wikimedia.org/wikipedia/commons/4/44/Microsoft_logo.svg",
        "description": "Cloud, productivity, and platform engineering company",
        "tech_stack": ["C#", "TypeScript", "Azure", "Python"],
        "interview_style": "collaborative_problem_solving",
    },
    {
        "name": "Uber",
        "slug": "uber",
        "logo_url": "https://upload.wikimedia.org/wikipedia/commons/c/cc/Uber_logo_2018.png",
        "description": "Mobility, delivery, and marketplace technology company",
        "tech_stack": ["Go", "Java", "Python", "Kafka"],
        "interview_style": "systems_and_scalability",
    },
    {
        "name": "Datadog",
        "slug": "datadog",
        "logo_url": "https://upload.wikimedia.org/wikipedia/commons/6/64/Datadog_logo.svg",
        "description": "Observability and cloud monitoring platform",
        "tech_stack": ["Go", "Python", "Kafka", "Kubernetes"],
        "interview_style": "debugging_and_observability",
    },
]

PROBLEMS = {
    "easy": {
        "title": "Two Sum",
        "description": "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.\n\nYou may assume that each input would have exactly one solution, and you may not use the same element twice.",
        "starter_code": 'def two_sum(nums: list[int], target: int) -> list[int]:\n    """Return indices of two numbers that add up to target."""\n    # Your code here\n    pass\n',
        "test_cases": [
            {"input": "2, 7, 11, 15\n9", "expected": "[0, 1]"},
            {"input": "3, 2, 4\n6", "expected": "[1, 2]"},
            {"input": "3, 3\n6", "expected": "[0, 1]"}
        ],
    },
    "medium": {
        "title": "LRU Cache",
        "description": "Design a data structure that follows the constraints of a Least Recently Used (LRU) cache.\n\nImplement the LRUCache class with get(key) and put(key, value) methods.",
        "starter_code": 'class LRUCache:\n    def __init__(self, capacity: int):\n        self.capacity = capacity\n\n    def get(self, key: int) -> int:\n        pass\n\n    def put(self, key: int, value: int) -> None:\n        pass\n',
        "test_cases": [
            {"input": "put 1 1\nput 2 2\nget 1\nput 3 3\nget 2\nput 4 4\nget 1\nget 3\nget 4", "expected": "1\n-1\n-1\n3\n4"}
        ],
    },
    "hard": {
        "title": "Design Twitter",
        "description": "Design a simplified version of Twitter where users can post tweets, follow/unfollow other users, and see the 10 most recent tweets in their news feed.",
        "starter_code": 'class Twitter:\n    def __init__(self):\n        pass\n\n    def post_tweet(self, user_id: int, tweet_text: str) -> None:\n        pass\n\n    def get_news_feed(self, user_id: int) -> list[str]:\n        pass\n\n    def follow(self, follower_id: int, followee_id: int) -> None:\n        pass\n\n    def unfollow(self, follower_id: int, followee_id: int) -> None:\n        pass\n',
        "test_cases": [
            {"input": "post 1 hello\nfeed 1\nfollow 1 2\npost 2 world\nfeed 1\nunfollow 1 2\nfeed 1", "expected": "['hello']\n['world', 'hello']\n['hello']"}
        ],
    },
}


class InterviewService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def seed_companies(self) -> None:
        result = await self.db.execute(select(Company.slug))
        existing_slugs = set(result.scalars().all())
        for data in COMPANY_SEED:
            if data["slug"] not in existing_slugs:
                self.db.add(Company(**data))
        await self.db.flush()

    async def list_companies(self) -> list[Company]:
        result = await self.db.execute(select(Company).order_by(Company.name))
        return list(result.scalars().all())

    async def get_company(self, company_id: uuid.UUID) -> Company | None:
        result = await self.db.execute(select(Company).where(Company.id == company_id))
        return result.scalar_one_or_none()

    async def create_interview(self, data: InterviewCreate) -> Interview:
        problem = PROBLEMS.get(data.difficulty, PROBLEMS["medium"])
        interview = Interview(
            company_id=data.company_id,
            candidate_name=data.candidate_name,
            candidate_email=data.candidate_email,
            role=data.role,
            difficulty=data.difficulty,
            language=data.language,
            problem_title=problem["title"],
            problem_description=problem["description"],
            starter_code=problem["starter_code"],
            test_cases=problem.get("test_cases", []),
            status=InterviewStatus.SCHEDULED,
        )
        self.db.add(interview)
        await self.db.flush()
        await self.db.refresh(interview)
        return interview

    async def get_interview(self, interview_id: uuid.UUID) -> Interview | None:
        result = await self.db.execute(
            select(Interview)
            .options(selectinload(Interview.company), selectinload(Interview.report))
            .where(Interview.id == interview_id)
        )
        return result.scalar_one_or_none()

    async def list_interviews(
        self, status: InterviewStatus | None = None, limit: int = 50
    ) -> list[Interview]:
        query = select(Interview).options(selectinload(Interview.company))
        if status:
            query = query.where(Interview.status == status)
        query = query.order_by(Interview.created_at.desc()).limit(limit)
        result = await self.db.execute(query)
        return list(result.scalars().all())

    async def start_interview(self, interview_id: uuid.UUID) -> Interview | None:
        interview = await self.get_interview(interview_id)
        if not interview:
            return None
        interview.status = InterviewStatus.IN_PROGRESS
        interview.started_at = datetime.utcnow()
        await self.db.flush()
        return interview

    async def complete_interview(
        self, interview_id: uuid.UUID, hire_score: float | None = None
    ) -> Interview | None:
        interview = await self.get_interview(interview_id)
        if not interview:
            return None
        interview.status = InterviewStatus.COMPLETED
        interview.completed_at = datetime.utcnow()
        if hire_score is not None:
            interview.hire_score = hire_score
        await self.db.flush()
        return interview

    async def update_interview(
        self, interview_id: uuid.UUID, data: InterviewUpdate
    ) -> Interview | None:
        interview = await self.get_interview(interview_id)
        if not interview:
            return None
        if data.status is not None:
            interview.status = data.status
        if data.hire_score is not None:
            interview.hire_score = data.hire_score
        await self.db.flush()
        return interview

    async def get_dashboard_stats(self) -> dict:
        total = await self.db.scalar(select(func.count()).select_from(Interview))
        active = await self.db.scalar(
            select(func.count()).select_from(Interview).where(
                Interview.status == InterviewStatus.IN_PROGRESS
            )
        )
        completed = await self.db.scalar(
            select(func.count()).select_from(Interview).where(
                Interview.status == InterviewStatus.COMPLETED
            )
        )
        avg_score = await self.db.scalar(
            select(func.avg(Interview.hire_score)).where(Interview.hire_score.isnot(None))
        )
        recent = await self.list_interviews(limit=5)
        return {
            "total_interviews": total or 0,
            "active_interviews": active or 0,
            "completed_interviews": completed or 0,
            "average_hire_score": round(float(avg_score or 0), 1),
            "recent_interviews": recent,
        }
